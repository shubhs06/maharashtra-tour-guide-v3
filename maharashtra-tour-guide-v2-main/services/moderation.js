const Report = require('../models/Report');

// When content is hidden/deleted, its open reports are finished too, so the admin queue
// doesn't fill up with items that no longer need attention.
async function resolveOpenReports(targetType, targetId, { by = null, note = '' } = {}) {
  const result = await Report.updateMany(
    { targetType, targetId, status: 'open' },
    { status: 'resolved', resolvedBy: by, resolvedAt: new Date(), adminNote: note.slice(0, 500) }
  );
  return result.modifiedCount;
}

module.exports = { resolveOpenReports };
