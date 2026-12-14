const express = require('express');
const router = express.Router();
const Report = require('../models/Report');
const AiScan = require('../models/AiScan');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const ai = require('../services/ai');
const v = require('../validators');

router.use(protect, authorize('admin'));

// ---------------------------------------------------------------- report queue
// GET /api/admin/reports?status=&source=&targetType=&reason=&page=&limit=
router.get('/reports', v.adminListReports, validate, async (req, res) => {
  const { status, source, targetType, reason } = req.query;
  const page = req.query.page || 1;
  const limit = req.query.limit || 20;

  const filter = {};
  if (status) filter.status = status;
  if (source) filter.source = source;
  if (targetType) filter.targetType = targetType;
  if (reason) filter.reason = reason;

  const [reports, total] = await Promise.all([
    Report.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('reporter', 'name email'),
    Report.countDocuments(filter),
  ]);

  // "3 people reported this" helps the admin decide what to look at first
  const counts = await Report.aggregate([
    { $match: { status: 'open', targetId: { $in: reports.map((r) => r.targetId) } } },
    { $group: { _id: { type: '$targetType', id: '$targetId' }, n: { $sum: 1 } } },
  ]);
  const countFor = Object.fromEntries(counts.map((c) => [`${c._id.type}:${c._id.id}`, c.n]));

  res.set('X-Total-Count', String(total));
  res.json(reports.map((r) => ({ ...r.toObject(), openReportsOnTarget: countFor[`${r.targetType}:${r.targetId}`] || 0 })));
});

// PATCH /api/admin/reports/:id   body: { status: "resolved" | "dismissed", note?, applyToAll? }
// "resolved" = it was a real problem and you dealt with it. "dismissed" = nothing wrong.
// Take the action itself with the existing endpoints (hide/delete itinerary, delete review, deactivate guide).
router.patch('/reports/:id', v.resolveReport, validate, async (req, res) => {
  const report = await Report.findById(req.params.id);
  if (!report) throw new ApiError(404, 'Report not found');
  if (report.status !== 'open') throw new ApiError(409, `This report is already ${report.status}`);

  const update = { status: req.body.status, resolvedBy: req.user.id, resolvedAt: new Date(), adminNote: req.body.note || '' };
  let affected = 1;
  if (req.body.applyToAll) {
    const r = await Report.updateMany({ targetType: report.targetType, targetId: report.targetId, status: 'open' }, update);
    affected = r.modifiedCount;
  } else {
    report.set(update);
    await report.save();
  }
  res.json({ report: await Report.findById(report._id), affected });
});

// ---------------------------------------------------------------- AI flagging controls
async function aiStatus() {
  const settings = await ai.getSettings();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [scansLast24h, openAiFlags, totalAiFlags] = await Promise.all([
    AiScan.countDocuments({ scannedAt: { $gte: since } }),
    Report.countDocuments({ source: 'ai', status: 'open' }),
    Report.countDocuments({ source: 'ai' }),
  ]);
  return {
    configured: ai.isConfigured(),               // is an API key present on the server?
    enabled: settings.aiEnabled,                 // has an admin switched it on?
    active: ai.isConfigured() && settings.aiEnabled,
    provider: 'anthropic',
    model: ai.model(),
    threshold: settings.aiThreshold,
    dailyLimit: settings.aiDailyLimit,
    scansLast24h,
    openAiFlags,
    totalAiFlags,
    lastRunAt: settings.aiLastRunAt,
    lastError: settings.aiLastError || null,
    lastErrorAt: settings.aiLastErrorAt,
  };
}

// GET /api/admin/moderation/ai
router.get('/moderation/ai', async (req, res) => {
  res.json(await aiStatus());
});

// PUT /api/admin/moderation/ai   body: { enabled?, threshold?, dailyLimit? }
router.put('/moderation/ai', v.updateAiSettings, validate, async (req, res) => {
  const { enabled, threshold, dailyLimit } = req.body;
  if (enabled === true && !ai.isConfigured()) {
    throw new ApiError(409, 'AI flagging cannot be turned on yet: no API key is configured on the server (ANTHROPIC_API_KEY)');
  }
  const settings = await ai.getSettings();
  if (enabled !== undefined) settings.aiEnabled = enabled;
  if (threshold !== undefined) settings.aiThreshold = threshold;
  if (dailyLimit !== undefined) settings.aiDailyLimit = dailyLimit;
  settings.updatedBy = req.user.id;
  await settings.save();
  res.json(await aiStatus());
});

// POST /api/admin/moderation/ai/scan   body: { targetType: "itinerary" | "review", targetId }
// Checks ONE item right now (even while automatic flagging is off), so an admin can test the API key
// and the AI's judgement before enabling it. A flagged result is added to the report queue.
router.post('/moderation/ai/scan', v.aiScanTarget, validate, async (req, res) => {
  const result = await ai.scan(req.body.targetType, req.body.targetId, { manual: true });
  if (result.skipped === 'not_configured') throw new ApiError(409, 'No API key is configured on the server (ANTHROPIC_API_KEY)');
  if (result.skipped === 'target_missing') throw new ApiError(404, 'Content not found');
  if (result.error) throw new ApiError(502, `The AI provider could not check this: ${result.error}`);
  if (result.skipped) return res.json({ result: 'skipped', reason: result.skipped });
  res.json({ result: result.flagged ? 'flagged' : 'clean', ...result });
});

module.exports = router;
