const mongoose = require('mongoose');

const ReviewSchema = new mongoose.Schema(
  {
    guide: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tourist: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // One review per completed booking: the unique index makes this race-proof
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

ReviewSchema.index({ guide: 1, createdAt: -1 });

// Recompute the guide's denormalised ratingAverage / ratingCount.
// Called after every create / update / delete so listings can sort by rating cheaply.
ReviewSchema.statics.recalculate = async function (guideId) {
  const User = mongoose.model('User');
  const [stats] = await this.aggregate([
    { $match: { guide: new mongoose.Types.ObjectId(String(guideId)) } },
    { $group: { _id: '$guide', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await User.findByIdAndUpdate(guideId, {
    ratingAverage: stats ? Math.round(stats.avg * 10) / 10 : 0,
    ratingCount: stats ? stats.count : 0,
  });
};

module.exports = mongoose.model('Review', ReviewSchema);
