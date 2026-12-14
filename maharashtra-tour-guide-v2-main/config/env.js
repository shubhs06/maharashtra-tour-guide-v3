const dotenv = require('dotenv');
dotenv.config();

const required = ['MONGO_URI', 'JWT_SECRET'];

function validateEnv() {
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    console.error(`Missing required environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }
  if (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32) {
    console.error('JWT_SECRET must be at least 32 characters in production');
    process.exit(1);
  }
}

// Comma-separated list, e.g. "https://app.vercel.app,http://localhost:5173"
function allowedOrigins() {
  return (process.env.CLIENT_URLS || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

// How many reverse proxies sit in front of this server (Render has one). Needed so the REAL visitor's IP
// is used by the rate limiter; without it every visitor would look like the proxy and share one limit.
// Override with TRUST_PROXY=0 (none) or a number of hops.
function trustProxyHops() {
  if (process.env.TRUST_PROXY !== undefined) return Number(process.env.TRUST_PROXY) || 0;
  return process.env.NODE_ENV === 'production' || process.env.RENDER ? 1 : 0;
}

module.exports = { validateEnv, allowedOrigins, trustProxyHops };
