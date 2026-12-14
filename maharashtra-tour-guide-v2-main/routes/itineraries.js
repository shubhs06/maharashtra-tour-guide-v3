const express = require('express');
const router = express.Router();
const Itinerary = require('../models/Itinerary');
const Destination = require('../models/Destination');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect, authorize, optionalAuth } = require('../middleware/auth');
const { escapeRegex } = require('../utils/regex');
const { sanitizeItinerary } = require('../utils/itinerary');
const { resolveOpenReports } = require('../services/moderation');
const ai = require('../services/ai');
const v = require('../validators');

// Lists don't need every stop of every day: send summary fields + only the cover (first) media item.
const LIST_PROJECTION = { days: 0, media: { $slice: 1 } };
const GUIDE_PUBLIC = 'name location speciality languages ratingAverage ratingCount';

// Run the whitelist/validation, and make sure linked destinations really exist.
async function cleanBody(req, { partial }) {
  const { data, errors } = sanitizeItinerary(req.body || {}, { guideId: req.user.id, partial });

  const ids = [...new Set((data.days || []).flatMap((d) => d.stops.map((s) => s.destination)).filter(Boolean))];
  if (ids.length && !errors.length) {
    const found = await Destination.countDocuments({ _id: { $in: ids } });
    if (found !== ids.length) errors.push({ field: 'days', message: 'One or more linked destinations do not exist' });
  }
  if (errors.length) throw new ApiError(400, errors[0].message, errors);
  return data;
}

const assertPublishable = (doc) => {
  if (doc.status === 'published' && !doc.days.some((d) => d.stops.length)) {
    throw new ApiError(400, 'Add at least one day with one stop before publishing');
  }
};

// ---------------------------------------------------------------- reads
// GET /api/itineraries?search=&guide=&destination=&maxDays=&sort=&page=&limit=   (public: published only)
router.get('/', v.listItineraries, validate, async (req, res) => {
  const { search, guide, destination, maxDays, sort } = req.query;
  const page = req.query.page || 1;
  const limit = req.query.limit || 12;

  // Itineraries of deactivated guides disappear from the public automatically
  const activeGuides = await User.find({ role: 'guide', isActive: true }).distinct('_id');
  const filter = { status: 'published', hiddenByAdmin: { $ne: true }, guide: { $in: activeGuides } };
  if (guide) filter.guide = { $in: activeGuides.filter((id) => String(id) === guide) };
  if (destination) filter['days.stops.destination'] = destination;
  if (maxDays) filter.durationDays = { $lte: maxDays };
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: rx }, { summary: rx }];
  }
  const sorts = { newest: { createdAt: -1 }, shortest: { durationDays: 1, createdAt: -1 }, longest: { durationDays: -1, createdAt: -1 } };

  const [items, total] = await Promise.all([
    Itinerary.find(filter)
      .select(LIST_PROJECTION)
      .sort(sorts[sort] || sorts.newest)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('guide', GUIDE_PUBLIC),
    Itinerary.countDocuments(filter),
  ]);
  res.set('X-Total-Count', String(total));
  res.json(items);
});

// GET /api/itineraries/mine  (guide: own itineraries, drafts included)
// Declared before '/:id' so "mine" is never read as an id.
router.get('/mine', protect, authorize('guide'), async (req, res) => {
  const items = await Itinerary.find({ guide: req.user.id }).select(LIST_PROJECTION).sort({ updatedAt: -1 });
  res.json(items);
});

// GET /api/itineraries/:id  (published = public; drafts only for the owner or an admin)
router.get('/:id', optionalAuth, v.itineraryId, validate, async (req, res) => {
  const itinerary = await Itinerary.findById(req.params.id)
    .populate('guide', `${GUIDE_PUBLIC} isActive`)
    .populate('days.stops.destination', 'name slug category region');
  if (!itinerary) throw new ApiError(404, 'Itinerary not found');

  const isOwner = req.user && String(itinerary.guide._id) === req.user.id;
  const isAdmin = req.user && req.user.role === 'admin';
  const publiclyVisible = itinerary.status === 'published' && !itinerary.hiddenByAdmin && itinerary.guide.isActive;
  if (!publiclyVisible && !isOwner && !isAdmin) throw new ApiError(404, 'Itinerary not found');

  res.json(itinerary);
});

// ---------------------------------------------------------------- writes
// POST /api/itineraries  (guide)
router.post('/', protect, authorize('guide'), async (req, res) => {
  const data = await cleanBody(req, { partial: false });
  const itinerary = new Itinerary({ ...data, guide: req.user.id });
  assertPublishable(itinerary);
  await itinerary.save();
  if (itinerary.status === 'published') ai.scheduleScan('itinerary', itinerary._id);   // optional, never blocks
  res.status(201).json(itinerary);
});

// PUT /api/itineraries/:id  (owner). Partial: send only what changes. A `days` or `media` list REPLACES the old one.
router.put('/:id', protect, authorize('guide'), v.itineraryId, validate, async (req, res) => {
  const itinerary = await Itinerary.findById(req.params.id);
  if (!itinerary) throw new ApiError(404, 'Itinerary not found');
  if (String(itinerary.guide) !== req.user.id) throw new ApiError(403, 'You can only edit your own itineraries');

  itinerary.set(await cleanBody(req, { partial: true }));
  assertPublishable(itinerary);
  await itinerary.save();
  if (itinerary.status === 'published') ai.scheduleScan('itinerary', itinerary._id);
  res.json(itinerary);
});

// DELETE /api/itineraries/:id  (owner, or an admin moderating)
router.delete('/:id', protect, authorize('guide', 'admin'), v.itineraryId, validate, async (req, res) => {
  const itinerary = await Itinerary.findById(req.params.id);
  if (!itinerary) throw new ApiError(404, 'Itinerary not found');
  if (req.user.role !== 'admin' && String(itinerary.guide) !== req.user.id) {
    throw new ApiError(403, 'You can only delete your own itineraries');
  }
  await itinerary.deleteOne();
  await resolveOpenReports('itinerary', itinerary._id, { by: req.user.role === 'admin' ? req.user.id : null, note: 'Itinerary deleted' });
  res.json({ message: 'Itinerary deleted' });
});

module.exports = router;
