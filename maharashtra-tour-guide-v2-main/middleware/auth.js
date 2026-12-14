const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');

// Authentication: who is making the request?
// Loads the user from the DB on every request so that deactivated accounts
// and role changes take effect immediately (not only when the JWT expires).
const protect = async (req, res, next) => {
  const header = req.header('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new ApiError(401, 'Not authenticated');

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new ApiError(401, 'Invalid or expired token');
  }

  const user = await User.findById(decoded.id);
  if (!user || !user.isActive) {
    throw new ApiError(401, 'Account not found or deactivated');
  }

  req.user = { id: user._id.toString(), role: user.role, name: user.name };
  next();
};

// Authorization (RBAC): is this role allowed to do this?
// Usage: router.post('/', protect, authorize('tourist'), handler)
const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    throw new ApiError(403, 'You do not have permission to perform this action');
  }
  next();
};

// For public routes that behave differently for logged-in users (e.g. an owner viewing their draft).
// A missing or invalid token is NOT an error here: the request just continues as anonymous.
const optionalAuth = async (req, res, next) => {
  const header = req.header('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (user && user.isActive) req.user = { id: user._id.toString(), role: user.role, name: user.name };
    } catch {
      /* treat as anonymous */
    }
  }
  next();
};

module.exports = { protect, authorize, optionalAuth };
