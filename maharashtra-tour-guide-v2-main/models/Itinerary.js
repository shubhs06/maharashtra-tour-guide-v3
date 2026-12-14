const mongoose = require('mongoose');
const { SEASONS } = require('./Destination');

const STOP_TYPES = ['place', 'hotel', 'food', 'activity', 'transport'];
const STATUSES = ['draft', 'published'];

const MediaSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    type: { type: String, enum: ['image', 'video'], required: true },
    caption: { type: String, default: '', maxlength: 200 },
  },
  { _id: false }
);

// One thing to do/see/eat/sleep at: a place, a hotel, a food stop...
const StopSchema = new mongoose.Schema({
  type: { type: String, enum: STOP_TYPES, required: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, default: '', maxlength: 1000 },
  time: { type: String, default: '', maxlength: 40 },           // "09:00", "Morning"...
  address: { type: String, default: '', maxlength: 200 },
  priceEstimate: { type: Number, min: 0, default: null },       // per person (food/activity) or per night (hotel)
  destination: { type: mongoose.Schema.Types.ObjectId, ref: 'Destination', default: null }, // only for type "place"
  media: { type: [MediaSchema], default: [] },
});

const DaySchema = new mongoose.Schema({
  title: { type: String, default: '', maxlength: 120 },
  notes: { type: String, default: '', maxlength: 1000 },
  stops: { type: [StopSchema], default: [] },
});

const ItinerarySchema = new mongoose.Schema(
  {
    guide: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    summary: { type: String, default: '', maxlength: 300 },
    description: { type: String, default: '', maxlength: 3000 },
    bestSeason: { type: [{ type: String, enum: SEASONS }], default: [] },
    pricePerPerson: { type: Number, min: 0, default: null },
    media: { type: [MediaSchema], default: [] },                 // cover + gallery; first item is the cover
    days: { type: [DaySchema], default: [] },
    durationDays: { type: Number, default: 0 },                  // derived from days.length
    status: { type: String, enum: STATUSES, default: 'draft' },

    // ---- Admin moderation (guides cannot set these; see utils/itinerary.js whitelist)
    // `$ne: true` is used when filtering, so documents created before this field existed stay visible.
    hiddenByAdmin: { type: Boolean, default: false },
    moderationReason: { type: String, default: '', maxlength: 500 },
    moderatedAt: { type: Date, default: null },
    moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, select: false },
  },
  { timestamps: true }
);

ItinerarySchema.index({ status: 1, createdAt: -1 });
ItinerarySchema.index({ guide: 1, createdAt: -1 });
ItinerarySchema.index({ 'days.stops.destination': 1 });

ItinerarySchema.pre('validate', function () {
  this.durationDays = this.days.length;
});

module.exports = mongoose.model('Itinerary', ItinerarySchema);
module.exports.STOP_TYPES = STOP_TYPES;
module.exports.STATUSES = STATUSES;
