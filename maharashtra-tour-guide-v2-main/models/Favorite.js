const mongoose = require('mongoose');

// Separate collection (not an array on User) so it scales and can't bloat user documents.
const FavoriteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    destination: { type: mongoose.Schema.Types.ObjectId, ref: 'Destination', required: true },
  },
  { timestamps: true }
);

FavoriteSchema.index({ user: 1, destination: 1 }, { unique: true });

module.exports = mongoose.model('Favorite', FavoriteSchema);
