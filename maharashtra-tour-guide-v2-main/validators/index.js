const { body, param, query } = require('express-validator');
const { CATEGORIES, REGIONS, SEASONS } = require('../models/Destination');
const { TARGET_TYPES, REASONS } = require('../models/Report');

const mongoId = (name, where = param) =>
  where(name).isMongoId().withMessage(`Invalid ${name}`);

const guideFields = [
  body('location').optional().trim().isLength({ max: 100 }).withMessage('Location is too long'),
  body('speciality').optional().trim().isLength({ max: 100 }).withMessage('Speciality is too long'),
  body('experience')
    .optional({ values: 'falsy' })
    .isInt({ min: 0, max: 60 })
    .withMessage('Experience must be between 0 and 60 years')
    .toInt(),
  body('bio').optional().trim().isLength({ max: 500 }).withMessage('Bio must be 500 characters or fewer'),
  body('languages')
    .optional()
    .isArray({ max: 10 })
    .withMessage('Languages must be a list of up to 10 items'),
  body('languages.*').optional().isString().trim().isLength({ min: 1, max: 30 }),
  body('pricePerDay')
    .optional({ values: 'falsy' })
    .isFloat({ min: 0, max: 1000000 })
    .withMessage('Price per day must be a positive number')
    .toFloat(),
];

const register = [
  body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Name must be 2-60 characters'),
  body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail(),
  body('password')
    .isLength({ min: 8, max: 72 })
    .withMessage('Password must be 8-72 characters')
    .matches(/[A-Za-z]/)
    .withMessage('Password must contain a letter')
    .matches(/\d/)
    .withMessage('Password must contain a number'),
  // Admins are never created through public registration (see scripts/seed.js)
  body('role')
    .optional()
    .isIn(['tourist', 'guide'])
    .withMessage('Role must be tourist or guide'),
  ...guideFields,
  body('location')
    .if(body('role').equals('guide'))
    .trim()
    .notEmpty()
    .withMessage('Location is required for guides'),
  body('speciality')
    .if(body('role').equals('guide'))
    .trim()
    .notEmpty()
    .withMessage('Speciality is required for guides'),
];

const login = [
  body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

const updateGuideProfile = [...guideFields];

const guideId = [mongoId('id')];

const listGuides = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
];

const createBooking = [
  mongoId('guideId', body),
  body('date')
    .isISO8601({ strict: true })
    .withMessage('Enter a valid date (YYYY-MM-DD)')
    .custom((value) => {
      const d = new Date(value);
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      if (d < today) throw new Error('Tour date cannot be in the past');
      return true;
    }),
  body('itineraryId').optional({ values: 'null' }).isMongoId().withMessage('Invalid itineraryId'),
  body('location').trim().isLength({ min: 2, max: 100 }).withMessage('Location must be 2-100 characters'),
  body('message').optional().trim().isLength({ max: 500 }).withMessage('Message must be 500 characters or fewer'),
];

const updateBookingStatus = [
  mongoId('id'),
  body('status').isIn(['accepted', 'rejected']).withMessage('Status must be accepted or rejected'),
];

// ---------- Destinations ----------
const destinationFields = (isCreate) => {
  const req = (chain, msg) => (isCreate ? chain.exists({ checkFalsy: true }).withMessage(msg) : chain.optional());
  return [
    req(body('name').trim(), 'Name is required').isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
    req(body('shortDescription').trim(), 'Short description is required').isLength({ max: 200 }).withMessage('Short description must be 200 characters or fewer'),
    req(body('description').trim(), 'Description is required').isLength({ max: 5000 }).withMessage('Description must be 5000 characters or fewer'),
    req(body('category'), 'Category is required').isIn(CATEGORIES).withMessage(`Category must be one of: ${CATEGORIES.join(', ')}`),
    req(body('region'), 'Region is required').isIn(REGIONS).withMessage(`Region must be one of: ${REGIONS.join(', ')}`),
    req(body('district').trim(), 'District is required').isLength({ max: 60 }).withMessage('District is too long'),
    body('bestSeason').optional().isArray({ max: 4 }).withMessage('bestSeason must be a list'),
    body('bestSeason.*').optional().isIn(SEASONS).withMessage(`Season must be one of: ${SEASONS.join(', ')}`),
    body('entryFee').optional({ values: 'null' }).isFloat({ min: 0, max: 100000 }).withMessage('Entry fee must be 0 or more').toFloat(),
    body('timings').optional().trim().isLength({ max: 100 }).withMessage('Timings must be 100 characters or fewer'),
    body('tips').optional().isArray({ max: 15 }).withMessage('Tips must be a list of up to 15 items'),
    body('tips.*').optional().isString().trim().isLength({ min: 1, max: 300 }).withMessage('Each tip must be 1-300 characters'),
    body('images').optional().isArray({ max: 10 }).withMessage('Images must be a list of up to 10 URLs'),
    body('images.*').optional().isURL({ protocols: ['http', 'https'], require_protocol: true }).withMessage('Each image must be a valid http(s) URL'),
    body('lat').optional({ values: 'null' }).isFloat({ min: -90, max: 90 }).withMessage('Latitude must be between -90 and 90').toFloat(),
    body('lng').optional({ values: 'null' }).isFloat({ min: -180, max: 180 }).withMessage('Longitude must be between -180 and 180').toFloat(),
    body('isFeatured').optional().isBoolean().withMessage('isFeatured must be true or false').toBoolean(),
    body('isActive').optional().isBoolean().withMessage('isActive must be true or false').toBoolean(),
  ];
};

const createDestination = destinationFields(true);
const updateDestination = [mongoId('id'), ...destinationFields(false)];
const destinationId = [mongoId('id')];

const listDestinations = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('category').optional().isIn(CATEGORIES).withMessage('Unknown category'),
  query('region').optional().isIn(REGIONS).withMessage('Unknown region'),
  query('season').optional().isIn(SEASONS).withMessage('Unknown season'),
  query('featured').optional().isBoolean().withMessage('featured must be true or false'),
  query('sort').optional().isIn(['name', '-name', 'newest']).withMessage('sort must be name, -name or newest'),
];

// ---------- Bookings (cancel), Reviews, Favorites ----------
const bookingId = [mongoId('id')];

const ratingRule = (optional) => {
  const c = body('rating');
  return (optional ? c.optional() : c.exists().withMessage('Rating is required'))
    .isInt({ min: 1, max: 5 }).withMessage('Rating must be a whole number from 1 to 5').toInt();
};
const commentRule = body('comment').optional().trim().isLength({ max: 1000 }).withMessage('Comment must be 1000 characters or fewer');

const createReview = [mongoId('id'), ratingRule(false), commentRule];
const updateReview = [
  mongoId('id'), ratingRule(true), commentRule,
  body().custom((b) => {
    if (b.rating === undefined && b.comment === undefined) throw new Error('Provide a rating or a comment to update');
    return true;
  }),
];
const reviewId = [mongoId('id')];
const listReviews = [mongoId('id'), query('page').optional().isInt({ min: 1 }).toInt(), query('limit').optional().isInt({ min: 1, max: 50 }).toInt()];
const favoriteId = [mongoId('destinationId')];

// ---------- Admin ----------
const paging = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
];
const listUsers = [
  ...paging,
  query('role').optional().isIn(['tourist', 'guide', 'admin']).withMessage('Role must be tourist, guide or admin'),
  query('status').optional().isIn(['active', 'inactive']).withMessage('Status must be active or inactive'),
  query('search').optional().trim().isLength({ max: 100 }),
];
const userId = [mongoId('id')];
const setUserStatus = [
  mongoId('id'),
  body('isActive').isBoolean({ strict: true }).withMessage('isActive must be true or false'),
];
const adminListBookings = [
  ...paging,
  query('status').optional().isIn(['pending', 'accepted', 'rejected', 'cancelled']).withMessage('Unknown booking status'),
  query('guide').optional().isMongoId().withMessage('Invalid guide id'),
  query('tourist').optional().isMongoId().withMessage('Invalid tourist id'),
];
const adminListReviews = [
  ...paging,
  query('guide').optional().isMongoId().withMessage('Invalid guide id'),
  query('tourist').optional().isMongoId().withMessage('Invalid tourist id'),
  query('rating').optional().isInt({ min: 1, max: 5 }).withMessage('Rating must be 1-5').toInt(),
];

// ---------- Itineraries + uploads ----------
const itineraryId = [mongoId('id')];
const listItineraries = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
  query('guide').optional().isMongoId().withMessage('Invalid guide id'),
  query('destination').optional().isMongoId().withMessage('Invalid destination id'),
  query('maxDays').optional().isInt({ min: 1, max: 30 }).withMessage('maxDays must be 1-30').toInt(),
  query('sort').optional().isIn(['newest', 'shortest', 'longest']).withMessage('sort must be newest, shortest or longest'),
  query('search').optional().trim().isLength({ max: 100 }),
];
const adminListItineraries = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('guide').optional().isMongoId().withMessage('Invalid guide id'),
  query('status').optional().isIn(['draft', 'published']).withMessage('status must be draft or published'),
  query('hidden').optional().isBoolean().withMessage('hidden must be true or false'),
];
const moderateItinerary = [
  mongoId('id'),
  body('hidden').isBoolean({ strict: true }).withMessage('hidden must be true or false'),
  body('reason').custom((val, { req }) => {
    if (req.body.hidden === true && (typeof val !== 'string' || val.trim().length < 3 || val.trim().length > 500)) {
      throw new Error('A reason (3-500 characters) is required when hiding an itinerary');
    }
    return true;
  }),
];
const signUpload = [
  body('resourceType').isIn(['image', 'video']).withMessage('resourceType must be image or video'),
];

// ---------- Reports + AI moderation ----------
const createReport = [
  body('targetType').isIn(TARGET_TYPES).withMessage(`targetType must be one of: ${TARGET_TYPES.join(', ')}`),
  body('targetId').isMongoId().withMessage('Invalid targetId'),
  body('reason').isIn(REASONS).withMessage(`reason must be one of: ${REASONS.join(', ')}`),
  body('details').optional().trim().isLength({ max: 500 }).withMessage('Details must be 500 characters or fewer'),
  body('details').if(body('reason').equals('other')).trim().isLength({ min: 3 }).withMessage('Please describe the problem when choosing "other"'),
];
const adminListReports = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('status').optional().isIn(['open', 'resolved', 'dismissed']).withMessage('Unknown status'),
  query('source').optional().isIn(['user', 'ai']).withMessage('source must be user or ai'),
  query('targetType').optional().isIn(TARGET_TYPES).withMessage('Unknown targetType'),
  query('reason').optional().isIn(REASONS).withMessage('Unknown reason'),
];
const resolveReport = [
  mongoId('id'),
  body('status').isIn(['resolved', 'dismissed']).withMessage('status must be resolved or dismissed'),
  body('note').optional().trim().isLength({ max: 500 }).withMessage('Note must be 500 characters or fewer'),
  body('applyToAll').optional().isBoolean({ strict: true }).withMessage('applyToAll must be true or false'),
];
const updateAiSettings = [
  body('enabled').optional().isBoolean({ strict: true }).withMessage('enabled must be true or false'),
  body('threshold').optional().isFloat({ min: 0.5, max: 0.95 }).withMessage('threshold must be between 0.5 and 0.95').toFloat(),
  body('dailyLimit').optional().isInt({ min: 1, max: 10000 }).withMessage('dailyLimit must be 1-10000').toInt(),
  body().custom((b) => {
    if (b.enabled === undefined && b.threshold === undefined && b.dailyLimit === undefined) throw new Error('Provide enabled, threshold or dailyLimit');
    return true;
  }),
];
const aiScanTarget = [
  body('targetType').isIn(['itinerary', 'review']).withMessage('targetType must be itinerary or review'),
  body('targetId').isMongoId().withMessage('Invalid targetId'),
];

module.exports = {
  createReport,
  adminListReports,
  resolveReport,
  updateAiSettings,
  aiScanTarget,
  moderateItinerary,
  itineraryId,
  listItineraries,
  adminListItineraries,
  signUpload,
  listUsers,
  userId,
  setUserStatus,
  adminListBookings,
  adminListReviews,
  bookingId,
  createReview,
  updateReview,
  reviewId,
  listReviews,
  favoriteId,
  createDestination,
  updateDestination,
  destinationId,
  listDestinations,
  register,
  login,
  updateGuideProfile,
  guideId,
  listGuides,
  createBooking,
  updateBookingStatus,
};
