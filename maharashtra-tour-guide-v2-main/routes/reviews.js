const express = require('express');
const router = express.Router();
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const v = require('../validators');
const { resolveOpenReports } = require('../services/moderation');
const ai = require('../services/ai');

// Mounted at /api, so paths below are /api/guides/:id/reviews and /api/reviews/:id

// GET /api/guides/:id/reviews  (public)
router.get('/guides/:id/reviews', v.listReviews, validate, async (req, res) => {
  const guide = await User.findOne({ _id: req.params.id, role: 'guide', isActive: true });
  if (!guide) throw new ApiError(404, 'Guide not found');

  const page = req.query.page || 1;
  const limit = req.query.limit || 10;
  const [reviews, total] = await Promise.all([
    Review.find({ guide: guide._id })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('tourist', 'name'),
    Review.countDocuments({ guide: guide._id }),
  ]);

  res.set('X-Total-Count', String(total));
  res.json(reviews);
});

// POST /api/guides/:id/reviews  (tourist, only after a completed tour with this guide)
router.post('/guides/:id/reviews', protect, authorize('tourist'), v.createReview, validate, async (req, res) => {
  const guide = await User.findOne({ _id: req.params.id, role: 'guide', isActive: true });
  if (!guide) throw new ApiError(404, 'Guide not found');

  // "Completed" = accepted booking whose tour date has passed
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const completed = await Booking.find({
    tourist: req.user.id,
    guide: guide._id,
    status: 'accepted',
    date: { $lt: today },
  }).select('_id');
  if (!completed.length) {
    throw new ApiError(403, 'You can review a guide only after completing an accepted tour with them');
  }

  const alreadyReviewed = new Set(
    (await Review.find({ booking: { $in: completed.map((b) => b._id) } }).distinct('booking')).map(String)
  );
  const open = completed.find((b) => !alreadyReviewed.has(String(b._id)));
  if (!open) throw new ApiError(409, 'You have already reviewed all your tours with this guide');

  const review = await Review.create({
    guide: guide._id,
    tourist: req.user.id,
    booking: open._id,
    rating: req.body.rating,
    comment: req.body.comment,
  });
  await Review.recalculate(guide._id);
  if (review.comment) ai.scheduleScan('review', review._id);   // optional, never blocks

  await review.populate('tourist', 'name');
  res.status(201).json(review);
});

// PUT /api/reviews/:id  (author only)
router.put('/reviews/:id', protect, authorize('tourist'), v.updateReview, validate, async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) throw new ApiError(404, 'Review not found');
  if (String(review.tourist) !== req.user.id) throw new ApiError(403, 'You can only edit your own reviews');

  if (req.body.rating !== undefined) review.rating = req.body.rating;
  if (req.body.comment !== undefined) review.comment = req.body.comment;
  await review.save();
  await Review.recalculate(review.guide);
  if (review.comment) ai.scheduleScan('review', review._id);

  await review.populate('tourist', 'name');
  res.json(review);
});

// DELETE /api/reviews/:id  (author, or an admin moderating)
router.delete('/reviews/:id', protect, authorize('tourist', 'admin'), v.reviewId, validate, async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) throw new ApiError(404, 'Review not found');
  if (req.user.role !== 'admin' && String(review.tourist) !== req.user.id) {
    throw new ApiError(403, 'You can only delete your own reviews');
  }

  await review.deleteOne();
  await Review.recalculate(review.guide);
  await resolveOpenReports('review', review._id, { by: req.user.role === 'admin' ? req.user.id : null, note: 'Review deleted' });
  res.json({ message: 'Review deleted' });
});

module.exports = router;
