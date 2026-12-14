const mongoose = require('mongoose');

const BookingSchema = new mongoose.Schema(
  {
    tourist: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    guide: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Optional: the guide's itinerary the tourist wants to follow. The title is copied so the
    // booking still makes sense if the itinerary is later edited, hidden or deleted.
    itinerary: { type: mongoose.Schema.Types.ObjectId, ref: 'Itinerary', default: null },
    itineraryTitle: { type: String, default: '' },
    date: { type: Date, required: true },
    location: { type: String, required: true, trim: true, maxlength: 100 },
    message: { type: String, default: '', maxlength: 500 },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'cancelled'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

BookingSchema.index({ tourist: 1, createdAt: -1 });
BookingSchema.index({ guide: 1, createdAt: -1 });

module.exports = mongoose.model('Booking', BookingSchema);
