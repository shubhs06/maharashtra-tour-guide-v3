const express = require('express');
const router = express.Router();
const Report = require('../models/Report');
const Itinerary = require('../models/Itinerary');
const Review = require('../models/Review');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const v = require('../validators');

const MAX_REPORTS_PER_DAY = 20;

// Looks up the reported thing, but only if THIS user could see it (no probing for hidden/draft content)
// and returns what we need to store. Throws if it is missing or is the reporter's own content.
async function loadTarget(type, id, reporterId) {
  if (type === 'itinerary') {
    const it = await Itinerary.findOne({ _id: id, status: 'published', hiddenByAdmin: { $ne: true } }).populate('guide', 'isActive');
    if (!it || !it.guide || !it.guide.isActive) throw new ApiError(404, 'Content not found');
    return { label: it.title, owner: it.guide._id };
  }
  if (type === 'review') {
    const r = await Review.findById(id);
    if (!r) throw new ApiError(404, 'Content not found');
    return { label: `Review (${r.rating}/5): ${(r.comment || '').slice(0, 80)}`, owner: r.tourist };
  }
  const g = await User.findOne({ _id: id, role: 'guide', isActive: true });
  if (!g) throw new ApiError(404, 'Content not found');
  return { label: g.name, owner: g._id };
}

// POST /api/reports   (tourists and guides; admins review reports, they don't file them)
router.post('/', protect, authorize('tourist', 'guide'), v.createReport, validate, async (req, res) => {
  const { targetType, targetId, reason, details } = req.body;

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  if ((await Report.countDocuments({ reporter: req.user.id, createdAt: { $gte: since } })) >= MAX_REPORTS_PER_DAY) {
    throw new ApiError(429, 'You have sent too many reports today. Please try again tomorrow');
  }

  const target = await loadTarget(targetType, targetId, req.user.id);
  if (String(target.owner) === req.user.id) throw new ApiError(400, 'You cannot report your own content');

  if (await Report.findOne({ source: 'user', reporter: req.user.id, targetType, targetId })) {
    throw new ApiError(409, 'You have already reported this');
  }

  const report = await Report.create({
    source: 'user', reporter: req.user.id, targetType, targetId,
    targetLabel: target.label.slice(0, 200), targetOwner: target.owner, reason, details,
  });
  // The reporter only needs confirmation; they never see who/what else was reported
  res.status(201).json({ message: 'Thank you. An admin will review your report', id: report._id, status: report.status });
});

module.exports = router;
