const express = require('express');
const router = express.Router();
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { signToken, publicUser } = require('../utils/token');
const v = require('../validators');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimit');

// POST /api/auth/register  (public, tourist or guide only)
router.post('/register', registerLimiter, v.register, validate, async (req, res) => {
  const { name, email, password, role = 'tourist' } = req.body;

  if (await User.findOne({ email })) {
    throw new ApiError(409, 'User already exists');
  }

  const data = { name, email, password, role };
  if (role === 'guide') {
    const { location, speciality, experience, bio, languages, pricePerDay } = req.body;
    Object.assign(data, { location, speciality, experience, bio, languages, pricePerDay });
  }

  const user = await User.create(data);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/login
router.post('/login', loginLimiter, v.login, validate, async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  // Same message for "no such user" and "wrong password" -> no account enumeration
  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(400, 'Invalid credentials');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'This account has been deactivated');
  }

  res.json({ token: signToken(user), user: publicUser(user) });
});

// GET /api/auth/me  - current user's full profile
router.get('/me', protect, async (req, res) => {
  const user = await User.findById(req.user.id);
  res.json(user);
});

module.exports = router;
