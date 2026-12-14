const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const Destination = require('../models/Destination');
const Favorite = require('../models/Favorite');
const Itinerary = require('../models/Itinerary');
const Report = require('../models/Report');
const { resolveOpenReports } = require('../services/moderation');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { escapeRegex } = require('../utils/regex');
const v = require('../validators');

// Everything under /api/admin is admin-only. (Destination management lives in
// routes/destinations.js and review deletion in routes/reviews.js; both already allow admins.)
router.use(protect, authorize('admin'));

const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
const startOfTodayUTC = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};
const countBy = (rows, key = '_id') => Object.fromEntries(rows.map((r) => [r[key], r.count]));

// ---------------------------------------------------------------- stats
// GET /api/admin/stats  -> numbers for the dashboard
router.get('/stats', async (req, res) => {
  const [
    usersByRole, inactiveUsers, newUsers7, newUsers30,
    destByCategory, destActive, destFeatured,
    bookingsByStatus, bookings30,
    reviewStats, topGuides, mostSaved, itineraryByStatus, itineraryHidden, openReportsBySource,
  ] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    User.countDocuments({ isActive: false }),
    User.countDocuments({ createdAt: { $gte: daysAgo(7) } }),
    User.countDocuments({ createdAt: { $gte: daysAgo(30) } }),
    Destination.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Destination.countDocuments({ isActive: true }),
    Destination.countDocuments({ isFeatured: true }),
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.countDocuments({ createdAt: { $gte: daysAgo(30) } }),
    Review.aggregate([{ $group: { _id: null, count: { $sum: 1 }, avg: { $avg: '$rating' } } }]),
    Booking.aggregate([
      { $match: { status: 'accepted' } },
      { $group: { _id: '$guide', acceptedBookings: { $sum: 1 } } },
      { $sort: { acceptedBookings: -1, _id: 1 } },
      { $limit: 5 },
      { $lookup: { from: User.collection.name, localField: '_id', foreignField: '_id', as: 'guide' } },
      { $unwind: '$guide' },
      { $project: { name: '$guide.name', location: '$guide.location', ratingAverage: '$guide.ratingAverage', ratingCount: '$guide.ratingCount', acceptedBookings: 1 } },
    ]),
    Favorite.aggregate([
      { $group: { _id: '$destination', saves: { $sum: 1 } } },
      { $sort: { saves: -1, _id: 1 } },
      { $limit: 5 },
      { $lookup: { from: Destination.collection.name, localField: '_id', foreignField: '_id', as: 'destination' } },
      { $unwind: '$destination' },
      { $project: { name: '$destination.name', slug: '$destination.slug', saves: 1 } },
    ]),
    Itinerary.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Itinerary.countDocuments({ hiddenByAdmin: true }),
    Report.aggregate([{ $match: { status: 'open' } }, { $group: { _id: '$source', count: { $sum: 1 } } }]),
  ]);

  const roles = countBy(usersByRole);
  const statuses = countBy(bookingsByStatus);
  const destTotal = destByCategory.reduce((n, r) => n + r.count, 0);
  const total = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);

  res.json({
    users: {
      total: total(roles),
      tourists: roles.tourist || 0,
      guides: roles.guide || 0,
      admins: roles.admin || 0,
      inactive: inactiveUsers,
      newLast7Days: newUsers7,
      newLast30Days: newUsers30,
    },
    destinations: {
      total: destTotal,
      active: destActive,
      hidden: destTotal - destActive,
      featured: destFeatured,
      byCategory: countBy(destByCategory),
    },
    bookings: {
      total: total(statuses),
      pending: statuses.pending || 0,
      accepted: statuses.accepted || 0,
      rejected: statuses.rejected || 0,
      cancelled: statuses.cancelled || 0,
      last30Days: bookings30,
    },
    reviews: {
      total: reviewStats[0]?.count || 0,
      averageRating: reviewStats[0] ? Math.round(reviewStats[0].avg * 10) / 10 : 0,
    },
    itineraries: {
      total: total(countBy(itineraryByStatus)),
      published: countBy(itineraryByStatus).published || 0,
      draft: countBy(itineraryByStatus).draft || 0,
      hidden: itineraryHidden,
    },
    reports: {
      open: total(countBy(openReportsBySource)),
      openFromUsers: countBy(openReportsBySource).user || 0,
      openFromAi: countBy(openReportsBySource).ai || 0,
    },
    topGuides,
    mostSavedDestinations: mostSaved,
  });
});

// ---------------------------------------------------------------- users
// GET /api/admin/users?role=&status=&search=&page=&limit=
router.get('/users', v.listUsers, validate, async (req, res) => {
  const { role, status, search } = req.query;
  const page = req.query.page || 1;
  const limit = req.query.limit || 20;

  const filter = {};
  if (role) filter.role = role;
  if (status) filter.isActive = status === 'active';
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  res.set('X-Total-Count', String(total));
  res.json(users);
});

// GET /api/admin/users/:id  -> profile + activity summary
router.get('/users/:id', v.userId, validate, async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');

  const [bookingsAsTourist, bookingsAsGuide, reviewsWritten, reviewsReceived, favorites] = await Promise.all([
    Booking.countDocuments({ tourist: user._id }),
    Booking.countDocuments({ guide: user._id }),
    Review.countDocuments({ tourist: user._id }),
    Review.countDocuments({ guide: user._id }),
    Favorite.countDocuments({ user: user._id }),
  ]);

  res.json({ user, activity: { bookingsAsTourist, bookingsAsGuide, reviewsWritten, reviewsReceived, favorites } });
});

// PATCH /api/admin/users/:id/status  body: { isActive: boolean }
// Deactivating locks the account out immediately (see middleware/auth.js) and cleans up open bookings.
router.patch('/users/:id/status', v.setUserStatus, validate, async (req, res) => {
  if (req.params.id === req.user.id) throw new ApiError(403, 'You cannot change your own account status');

  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (user.role === 'admin') throw new ApiError(403, 'Admin accounts cannot be deactivated here');

  const { isActive } = req.body;
  let affectedBookings = 0;

  if (user.isActive !== isActive) {
    user.isActive = isActive;
    await user.save();

    if (!isActive && user.role === 'guide') {
      // Tourists should not wait on a guide who is gone
      const r = await Booking.updateMany({ guide: user._id, status: 'pending' }, { status: 'rejected' });
      affectedBookings = r.modifiedCount;
      await resolveOpenReports('guide', user._id, { by: req.user.id, note: 'Guide deactivated' });
    } else if (!isActive && user.role === 'tourist') {
      const r = await Booking.updateMany(
        { tourist: user._id, status: { $in: ['pending', 'accepted'] }, date: { $gte: startOfTodayUTC() } },
        { status: 'cancelled' }
      );
      affectedBookings = r.modifiedCount;
    }
  }

  res.json({ user, affectedBookings });
});

// ---------------------------------------------------------------- bookings
// GET /api/admin/bookings?status=&guide=&tourist=&page=&limit=
router.get('/bookings', v.adminListBookings, validate, async (req, res) => {
  const { status, guide, tourist } = req.query;
  const page = req.query.page || 1;
  const limit = req.query.limit || 20;

  const filter = {};
  if (status) filter.status = status;
  if (guide) filter.guide = guide;
  if (tourist) filter.tourist = tourist;

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('tourist', 'name email')
      .populate('guide', 'name email location'),
    Booking.countDocuments(filter),
  ]);
  res.set('X-Total-Count', String(total));
  res.json(bookings);
});

// ---------------------------------------------------------------- reviews
// GET /api/admin/reviews?guide=&tourist=&rating=&page=&limit=   (delete via DELETE /api/reviews/:id)
router.get('/reviews', v.adminListReviews, validate, async (req, res) => {
  const { guide, tourist, rating } = req.query;
  const page = req.query.page || 1;
  const limit = req.query.limit || 20;

  const filter = {};
  if (guide) filter.guide = guide;
  if (tourist) filter.tourist = tourist;
  if (rating) filter.rating = rating;

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('tourist', 'name email')
      .populate('guide', 'name email'),
    Review.countDocuments(filter),
  ]);
  res.set('X-Total-Count', String(total));
  res.json(reviews);
});

// ---------------------------------------------------------------- itineraries
// GET /api/admin/itineraries?status=&guide=&page=&limit=   (delete via DELETE /api/itineraries/:id)
router.get('/itineraries', v.adminListItineraries, validate, async (req, res) => {
  const { status, guide, hidden } = req.query;
  const page = req.query.page || 1;
  const limit = req.query.limit || 20;

  const filter = {};
  if (status) filter.status = status;
  if (guide) filter.guide = guide;
  if (hidden !== undefined) filter.hiddenByAdmin = hidden === 'true' ? true : { $ne: true };

  const [items, total] = await Promise.all([
    Itinerary.find(filter)
      .select({ days: 0, media: { $slice: 1 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('guide', 'name email location isActive'),
    Itinerary.countDocuments(filter),
  ]);
  res.set('X-Total-Count', String(total));
  res.json(items);
});

// PATCH /api/admin/itineraries/:id/moderation   body: { hidden: true, reason: "Not related to tourism" } | { hidden: false }
// Hiding removes the plan from every public page and blocks new bookings on it, but keeps the data:
// the guide still sees it (with the reason) and can fix it, and an admin can restore it. Use
// DELETE /api/itineraries/:id to remove it permanently.
router.patch('/itineraries/:id/moderation', v.moderateItinerary, validate, async (req, res) => {
  const itinerary = await Itinerary.findById(req.params.id);
  if (!itinerary) throw new ApiError(404, 'Itinerary not found');

  itinerary.hiddenByAdmin = req.body.hidden;
  itinerary.moderationReason = req.body.hidden ? req.body.reason.trim() : '';
  itinerary.moderatedAt = new Date();
  itinerary.moderatedBy = req.user.id;
  await itinerary.save();
  if (req.body.hidden) {
    await resolveOpenReports('itinerary', itinerary._id, { by: req.user.id, note: `Hidden by admin: ${itinerary.moderationReason}` });
  }

  // moderatedBy is kept for auditing in the database but never sent to clients
  const out = itinerary.toObject();
  delete out.moderatedBy;
  res.json(out);
});

module.exports = router;
