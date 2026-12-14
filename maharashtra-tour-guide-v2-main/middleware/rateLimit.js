const rateLimit = require('express-rate-limit');

// Limits are read from the environment (with sensible defaults) so they can be tuned without code changes.
const num = (name, fallback) => Number(process.env[name] ?? fallback);

// Switched off while running the normal test suite (unless a test asks for it)
const enabled = () => process.env.NODE_ENV !== 'test' || process.env.RATE_LIMIT_IN_TEST === 'true';
const passthrough = (req, res, next) => next();

const make = (options) =>
  enabled()
    ? rateLimit({ standardHeaders: true, legacyHeaders: false, windowMs: 15 * 60 * 1000, ...options })
    : passthrough;

// Everything: protects the server from floods. Generous on purpose: one office, classroom or mobile network shares
// a single address, and a busy admin or a quick browse easily makes a few hundred requests.
const generalLimiter = make({ limit: num('GENERAL_RATE_LIMIT', 1000) });

// Brute-force protection for passwords. Only FAILED logins are counted, so ordinary users who sign in
// correctly are never affected, and /auth/me (called on every page load) is not limited by this at all.
const loginLimiter = make({
  limit: num('LOGIN_FAIL_LIMIT', 20),
  skipSuccessfulRequests: true,
  message: { message: 'Too many failed login attempts. Please try again in 15 minutes' },
});

// Stops mass account creation from one address, but leaves room for a classroom/office on shared Wi-Fi
const registerLimiter = make({
  windowMs: 60 * 60 * 1000,
  limit: num('REGISTER_LIMIT', 30),
  message: { message: 'Too many accounts created from this network. Please try again later' },
});

module.exports = { generalLimiter, loginLimiter, registerLimiter };
