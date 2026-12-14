const mongoose = require('mongoose');

const TARGET_TYPES = ['itinerary', 'review', 'guide'];
const REASONS = ['not_tourism', 'inappropriate', 'spam', 'misleading', 'other'];
const STATUSES = ['open', 'resolved', 'dismissed'];

// One queue for everything an admin should look at: reports from users AND flags from the AI helper.
const ReportSchema = new mongoose.Schema(
  {
    source: { type: String, enum: ['user', 'ai'], default: 'user' },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },   // null for AI flags

    targetType: { type: String, enum: TARGET_TYPES, required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    // Copied at report time so the queue still makes sense if the content is later edited or deleted
    targetLabel: { type: String, default: '', maxlength: 200 },
    targetOwner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

    reason: { type: String, enum: REASONS, required: true },
    details: { type: String, default: '', maxlength: 500 },

    // Only for source "ai"
    aiConfidence: { type: Number, min: 0, max: 1, default: null },
    aiExplanation: { type: String, default: '', maxlength: 300 },

    status: { type: String, enum: STATUSES, default: 'open' },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
    adminNote: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

ReportSchema.index({ status: 1, createdAt: -1 });
ReportSchema.index({ targetType: 1, targetId: 1, status: 1 });
// A user can report a given item only once, ever (stops repeat-report harassment). AI flags are exempt.
ReportSchema.index(
  { reporter: 1, targetType: 1, targetId: 1 },
  { unique: true, partialFilterExpression: { source: 'user' } }
);

module.exports = mongoose.model('Report', ReportSchema);
module.exports.TARGET_TYPES = TARGET_TYPES;
module.exports.REASONS = REASONS;
module.exports.STATUSES = STATUSES;
