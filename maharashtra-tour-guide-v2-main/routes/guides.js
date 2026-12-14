const express = require('express');
const router = express.Router();
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const v = require('../validators');
const { escapeRegex } = require('../utils/regex');


// GET /api/guides?search=&location=&speciality=&page=&limit=   (public)
router.get('/', v.listGuides, validate, async (req, res) => {
  const { search, location, speciality } = req.query;
  const page = req.query.page || 1;
  const limit = req.query.limit || 50;

  const filter = { role: 'guide', isActive: true };
  if (location) filter.location = new RegExp(escapeRegex(String(location)), 'i');
  if (speciality) filter.speciality = new RegExp(escapeRegex(String(speciality)), 'i');
  if (search) {
    const rx = new RegExp(escapeRegex(String(search)), 'i');
    filter.$or = [{ name: rx }, { location: rx }, { speciality: rx }, { bio: rx }];
  }

  const [guides, total] = await Promise.all([
    User.find(filter)
      .sort({ ratingAverage: -1, experience: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  res.set('X-Total-Count', String(total));
  res.json(guides);
});

// PUT /api/guides/profile  (guide edits own profile)
// Declared before '/:id' so "profile" is never treated as an id.
router.put(
  '/profile',
  protect,
  authorize('guide'),
  v.updateGuideProfile,
  validate,
  async (req, res) => {
    const allowed = ['location', 'speciality', 'experience', 'bio', 'languages', 'pricePerDay'];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    const guide = await User.findByIdAndUpdate(req.user.id, updates, {
      new: true,
      runValidators: true,
    });
    res.json(guide);
  }
);

// GET /api/guides/:id  (public)
router.get('/:id', v.guideId, validate, async (req, res) => {
  const guide = await User.findOne({ _id: req.params.id, role: 'guide', isActive: true });
  if (!guide) throw new ApiError(404, 'Guide not found');
  res.json(guide);
});

module.exports = router;
