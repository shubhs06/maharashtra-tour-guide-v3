const express = require('express');
const router = express.Router();
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const cloudinary = require('../utils/cloudinary');
const v = require('../validators');

// POST /api/uploads/sign   body: { resourceType: "image" | "video" }   (guides only)
//
// Returns a short-lived signature. The browser then POSTs the file straight to `uploadUrl` with
// form fields: file, api_key, timestamp, folder, signature. The response contains `secure_url`,
// which the guide saves in their itinerary (`media: [{ url, type, caption }]`).
// The API secret never leaves the server.
router.post('/sign', protect, authorize('guide'), v.signUpload, validate, (req, res) => {
  if (!cloudinary.isConfigured()) {
    throw new ApiError(503, 'Media uploads are not configured on this server');
  }
  res.json(cloudinary.buildUploadSignature(req.user.id, req.body.resourceType));
});

module.exports = router;
