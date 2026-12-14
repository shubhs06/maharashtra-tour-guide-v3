const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['tourist', 'guide', 'admin'];

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // select:false -> never returned unless explicitly requested with +password
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'tourist' },
    // Admins can deactivate an account instead of deleting it
    isActive: { type: Boolean, default: true },

    // ---- Guide-only fields ----
    location: { type: String, default: '', trim: true },
    speciality: { type: String, default: '', trim: true },
    experience: { type: Number, default: 0, min: 0 },
    bio: { type: String, default: '', maxlength: 500 },
    languages: { type: [String], default: [] },
    pricePerDay: { type: Number, default: 0, min: 0 },
    // Filled in by the reviews feature (Phase 3)
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

UserSchema.index({ role: 1, isActive: 1 });

// Hash on create / password change only
UserSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

UserSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

module.exports = mongoose.model('User', UserSchema);
module.exports.ROLES = ROLES;
