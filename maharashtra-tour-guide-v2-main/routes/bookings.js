const express = require('express');
const router = express.Router();
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const User = require('../models/User');
const Itinerary = require('../models/Itinerary');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const v = require('../validators');

const startOfTodayUTC = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

// POST /api/bookings  (tourist books a guide)
router.post('/', protect, authorize('tourist'), v.createBooking, validate, async (req, res) => {
  const { guideId, itineraryId, date, location, message } = req.body;

  const guide = await User.findOne({ _id: guideId, role: 'guide', isActive: true });
  if (!guide) throw new ApiError(404, 'Guide not found');

  // Optional: book a specific itinerary. It must be public (published, not hidden by an admin)
  // and must be one of THIS guide's itineraries.
  let itinerary = null;
  if (itineraryId) {
    itinerary = await Itinerary.findOne({ _id: itineraryId, status: 'published', hiddenByAdmin: { $ne: true } });
    if (!itinerary) throw new ApiError(404, 'Itinerary not found');
    if (String(itinerary.guide) !== String(guideId)) {
      throw new ApiError(400, 'This itinerary belongs to a different guide');
    }
  }

  // Block double-booking the same guide for the same day while a request is still alive
  const dayStart = new Date(date);
  dayStart.setUTCHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const duplicate = await Booking.findOne({
    tourist: req.user.id,
    guide: guideId,
    date: { $gte: dayStart, $lt: dayEnd },
    status: { $in: ['pending', 'accepted'] },
  });
  if (duplicate) throw new ApiError(409, 'You already have a booking with this guide on that date');

  const booking = await Booking.create({
    tourist: req.user.id,
    guide: guideId,
    itinerary: itinerary ? itinerary._id : null,
    itineraryTitle: itinerary ? itinerary.title : '',
    date,
    location,
    message,
  });
  res.status(201).json(booking);
});

// GET /api/bookings/my-bookings  (tourist)
// Each booking carries `reviewed` and `canReview` so the UI knows whether to show "Write a review".
router.get('/my-bookings', protect, authorize('tourist'), async (req, res) => {
  const bookings = await Booking.find({ tourist: req.user.id })
    .sort({ createdAt: -1 })
    .populate('guide', 'name email location speciality')
    .populate('itinerary', 'title durationDays')
    .lean();

  const reviewedIds = new Set(
    (await Review.find({ booking: { $in: bookings.map((b) => b._id) } }).distinct('booking')).map(String)
  );
  const today = startOfTodayUTC();

  res.json(
    bookings.map((b) => {
      const reviewed = reviewedIds.has(String(b._id));
      return {
        ...b,
        reviewed,
        canReview: b.status === 'accepted' && new Date(b.date) < today && !reviewed,
      };
    })
  );
});

// GET /api/bookings/requests  (guide)
router.get('/requests', protect, authorize('guide'), async (req, res) => {
  const bookings = await Booking.find({ guide: req.user.id })
    .sort({ createdAt: -1 })
    .populate('tourist', 'name email')
    .populate('itinerary', 'title durationDays');
  res.json(bookings);
});

// PUT /api/bookings/:id/status  (guide accepts or rejects THEIR OWN pending booking)
router.put(
  '/:id/status',
  protect,
  authorize('guide'),
  v.updateBookingStatus,
  validate,
  async (req, res) => {
    // Filtering by guide: req.user.id means a guide can never touch someone else's booking
    const booking = await Booking.findOne({ _id: req.params.id, guide: req.user.id });
    if (!booking) throw new ApiError(404, 'Booking not found');

    if (booking.status !== 'pending') {
      throw new ApiError(409, `Booking is already ${booking.status}`);
    }

    booking.status = req.body.status;
    await booking.save();
    res.json(booking);
  }
);

// PUT /api/bookings/:id/cancel  (tourist cancels THEIR OWN upcoming booking)
router.put('/:id/cancel', protect, authorize('tourist'), v.bookingId, validate, async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, tourist: req.user.id });
  if (!booking) throw new ApiError(404, 'Booking not found');

  if (!['pending', 'accepted'].includes(booking.status)) {
    throw new ApiError(409, `A ${booking.status} booking cannot be cancelled`);
  }
  if (booking.date < startOfTodayUTC()) {
    throw new ApiError(409, 'A past tour cannot be cancelled');
  }

  booking.status = 'cancelled';
  await booking.save();
  res.json(booking);
});

module.exports = router;
