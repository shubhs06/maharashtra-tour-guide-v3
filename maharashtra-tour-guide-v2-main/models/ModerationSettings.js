const mongoose = require('mongoose');

// A single document that holds the admin-controlled switches for AI flagging.
const ModerationSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'singleton', unique: true },
    aiEnabled: { type: Boolean, default: false },            // OFF until an admin turns it on
    aiThreshold: { type: Number, default: 0.7, min: 0.5, max: 0.95 },   // minimum confidence to flag
    aiDailyLimit: { type: Number, default: 500, min: 1, max: 10000 },   // max AI checks per rolling 24h (cost cap)
    aiLastRunAt: { type: Date, default: null },
    aiLastError: { type: String, default: '' },
    aiLastErrorAt: { type: Date, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ModerationSettings', ModerationSettingsSchema);
