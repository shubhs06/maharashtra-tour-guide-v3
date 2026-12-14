const crypto = require('crypto');
const { escapeRegex } = require('./regex');

// Direct-to-Cloudinary uploads: the browser uploads the file itself, using a signature we create.
// That keeps big videos off our server and out of MongoDB (Render's disk is wiped on every deploy).
const ROOT_FOLDER = 'maharashtra-tour-guide/itineraries';

const config = () => ({
  cloudName: process.env.CLOUDINARY_CLOUD_NAME,
  apiKey: process.env.CLOUDINARY_API_KEY,
  apiSecret: process.env.CLOUDINARY_API_SECRET,
});

const isConfigured = () => {
  const c = config();
  return Boolean(c.cloudName && c.apiKey && c.apiSecret);
};

// Cloudinary's algorithm: sort params by name, join as k=v&k=v, append the API secret, SHA-1.
const sign = (params, apiSecret) => {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
};

// Each guide uploads into their own folder; we only accept URLs from that folder (see mediaUrlError).
const folderFor = (guideId) => `${ROOT_FOLDER}/${guideId}`;

const buildUploadSignature = (guideId, resourceType) => {
  const { cloudName, apiKey, apiSecret } = config();
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = folderFor(guideId);
  return {
    cloudName,
    apiKey,
    timestamp,
    folder,
    signature: sign({ folder, timestamp }, apiSecret),
    resourceType,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
    // Cloudinary free-plan limits; the browser should check these before uploading
    maxFileSizeMB: resourceType === 'video' ? 100 : 10,
  };
};

// Returns an error message, or null if the URL is a valid upload by THIS guide to OUR cloud.
const mediaUrlError = (url, type, guideId) => {
  const { cloudName } = config();
  if (!cloudName) return 'Media uploads are not configured on this server';
  const re = new RegExp(
    `^https://res\\.cloudinary\\.com/${escapeRegex(cloudName)}/(image|video)/upload/(?:[^/\\s?#]+/)*` +
      `${escapeRegex(folderFor(guideId))}/[^\\s?#]+$`
  );
  const m = re.exec(url);
  if (!m) return 'Media must be uploaded through this app (unrecognised or foreign URL)';
  if (m[1] !== type) return `Media type "${type}" does not match the uploaded file (${m[1]})`;
  return null;
};

module.exports = { isConfigured, sign, folderFor, buildUploadSignature, mediaUrlError, ROOT_FOLDER };
