const mongoose = require('mongoose');
const slugify = require('../utils/slugify');

const CATEGORIES = [
  'fort', 'beach', 'temple', 'hill-station', 'wildlife', 'caves',
  'heritage', 'waterfall', 'lake', 'city', 'adventure',
];
const REGIONS = [
  'Konkan', 'Western Maharashtra', 'North Maharashtra', 'Marathwada', 'Vidarbha', 'Mumbai',
];
const SEASONS = ['winter', 'summer', 'monsoon', 'all-year'];

const DestinationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
    // URL-friendly id, e.g. /destinations/sinhagad-fort. Generated from name.
    slug: { type: String, unique: true, index: true },
    shortDescription: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    category: { type: String, required: true, enum: CATEGORIES },
    region: { type: String, required: true, enum: REGIONS },
    district: { type: String, required: true, trim: true, maxlength: 60 },
    bestSeason: { type: [{ type: String, enum: SEASONS }], default: [] },
    // null = unknown / not provided, 0 = free
    entryFee: { type: Number, min: 0, default: null },
    timings: { type: String, trim: true, maxlength: 100, default: '' },
    tips: { type: [String], default: [] },
    images: { type: [String], default: [] },
    lat: { type: Number, min: -90, max: 90, default: null },
    lng: { type: Number, min: -180, max: 180, default: null },
    isFeatured: { type: Boolean, default: false },
    // Hidden from the public when false (admins can still see/edit)
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

DestinationSchema.index({ category: 1, region: 1, isActive: 1 });
DestinationSchema.index({ isFeatured: 1, isActive: 1 });

// Keep slug in sync with name (runs on create and when name changes)
DestinationSchema.pre('validate', function () {
  if (this.isNew || this.isModified('name')) this.slug = slugify(this.name);
});

module.exports = mongoose.model('Destination', DestinationSchema);
module.exports.CATEGORIES = CATEGORIES;
module.exports.REGIONS = REGIONS;
module.exports.SEASONS = SEASONS;
