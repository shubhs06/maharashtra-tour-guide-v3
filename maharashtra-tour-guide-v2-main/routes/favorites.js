const express = require('express');
const router = express.Router();
const Favorite = require('../models/Favorite');
const Destination = require('../models/Destination');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const v = require('../validators');

router.use(protect, authorize('tourist'));

// GET /api/favorites  -> the tourist's saved destinations (newest first; hidden ones omitted)
router.get('/', async (req, res) => {
  const favorites = await Favorite.find({ user: req.user.id })
    .sort({ createdAt: -1 })
    .populate({ path: 'destination', match: { isActive: true } });
  res.json(favorites.map((f) => f.destination).filter(Boolean));
});

// PUT /api/favorites/:destinationId  -> save (idempotent)
router.put('/:destinationId', v.favoriteId, validate, async (req, res) => {
  const destination = await Destination.findOne({ _id: req.params.destinationId, isActive: true });
  if (!destination) throw new ApiError(404, 'Destination not found');

  await Favorite.updateOne(
    { user: req.user.id, destination: destination._id },
    { $setOnInsert: { user: req.user.id, destination: destination._id } },
    { upsert: true }
  );
  res.json({ favorited: true });
});

// DELETE /api/favorites/:destinationId  -> remove (idempotent)
router.delete('/:destinationId', v.favoriteId, validate, async (req, res) => {
  await Favorite.deleteOne({ user: req.user.id, destination: req.params.destinationId });
  res.json({ favorited: false });
});

module.exports = router;
