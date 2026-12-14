const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Destination = require('../models/Destination');
const { CATEGORIES, REGIONS, SEASONS } = Destination;
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { escapeRegex } = require('../utils/regex');
const v = require('../validators');

// Only these fields can be set through the API (prevents mass assignment of createdBy, slug, ...)
const WRITABLE = [
  'name', 'shortDescription', 'description', 'category', 'region', 'district',
  'bestSeason', 'entryFee', 'timings', 'tips', 'images', 'lat', 'lng', 'isFeatured', 'isActive',
];
const pick = (src) => Object.fromEntries(WRITABLE.filter((k) => src[k] !== undefined).map((k) => [k, src[k]]));

const SORTS = { name: { name: 1 }, '-name': { name: -1 }, newest: { createdAt: -1 } };

// Shared by the public list and the admin list
async function findDestinations(req, res, { includeInactive }) {
  const { search, category, region, season, featured, sort } = req.query;
  const page = req.query.page || 1;
  const limit = req.query.limit || 20;

  const filter = includeInactive ? {} : { isActive: true };
  if (category) filter.category = category;
  if (region) filter.region = region;
  if (season) filter.bestSeason = { $in: [season, 'all-year'] };
  if (featured !== undefined) filter.isFeatured = featured === 'true';
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { district: rx }, { shortDescription: rx }, { description: rx }];
  }

  const [items, total] = await Promise.all([
    Destination.find(filter)
      // featured first by default, then alphabetical
      .sort(SORTS[sort] || { isFeatured: -1, name: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Destination.countDocuments(filter),
  ]);

  res.set('X-Total-Count', String(total));
  res.json(items);
}

// GET /api/destinations/meta  -> values for filter dropdowns (public)
router.get('/meta', (req, res) => {
  res.json({ categories: CATEGORIES, regions: REGIONS, seasons: SEASONS });
});

// GET /api/destinations/admin/all  -> includes hidden ones (admin)
// Declared before '/:idOrSlug' so "admin" is never treated as a slug.
router.get('/admin/all', protect, authorize('admin'), v.listDestinations, validate, (req, res) =>
  findDestinations(req, res, { includeInactive: true })
);

// GET /api/destinations/admin/:id  -> one destination INCLUDING hidden ones (admin; used by the edit screen)
router.get('/admin/:id', protect, authorize('admin'), v.destinationId, validate, async (req, res) => {
  const destination = await Destination.findById(req.params.id);
  if (!destination) throw new ApiError(404, 'Destination not found');
  res.json(destination);
});

// GET /api/destinations?search=&category=&region=&season=&featured=&sort=&page=&limit=  (public)
router.get('/', v.listDestinations, validate, (req, res) =>
  findDestinations(req, res, { includeInactive: false })
);

// GET /api/destinations/:idOrSlug  (public; hidden ones are 404)
router.get('/:idOrSlug', async (req, res) => {
  const { idOrSlug } = req.params;
  const query = mongoose.isValidObjectId(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug.toLowerCase() };
  const destination = await Destination.findOne({ ...query, isActive: true });
  if (!destination) throw new ApiError(404, 'Destination not found');
  res.json(destination);
});

// POST /api/destinations  (admin)
router.post('/', protect, authorize('admin'), v.createDestination, validate, async (req, res) => {
  const destination = await Destination.create({ ...pick(req.body), createdBy: req.user.id });
  res.status(201).json(destination);
});

// PUT /api/destinations/:id  (admin)
router.put('/:id', protect, authorize('admin'), v.updateDestination, validate, async (req, res) => {
  const destination = await Destination.findById(req.params.id);
  if (!destination) throw new ApiError(404, 'Destination not found');

  // set()+save() (not findByIdAndUpdate) so the slug hook and schema validation run
  destination.set(pick(req.body));
  await destination.save();
  res.json(destination);
});

// DELETE /api/destinations/:id  (admin)
router.delete('/:id', protect, authorize('admin'), v.destinationId, validate, async (req, res) => {
  const destination = await Destination.findByIdAndDelete(req.params.id);
  if (!destination) throw new ApiError(404, 'Destination not found');
  res.json({ message: 'Destination deleted' });
});

module.exports = router;
