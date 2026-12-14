const mongoose = require('mongoose');

// Log of AI checks: used to skip unchanged content, enforce the daily cap, and show stats.
// Entries expire after 30 days.
const AiScanSchema = new mongoose.Schema({
  targetType: { type: String, required: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
  hash: { type: String, required: true },          // SHA-256 of the text that was checked
  flagged: { type: Boolean, default: false },
  category: { type: String, default: 'ok' },
  confidence: { type: Number, default: 0 },
  reason: { type: String, default: '' },
  model: { type: String, default: '' },
  scannedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 },
});

AiScanSchema.index({ targetType: 1, targetId: 1, scannedAt: -1 });

module.exports = mongoose.model('AiScan', AiScanSchema);
