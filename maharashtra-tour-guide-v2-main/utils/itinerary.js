// Validates + whitelists an itinerary request body. Nested arrays are awkward to express as
// express-validator chains, so this is a plain function: it returns only known fields
// (anything else, including `guide`, `_id`, `durationDays`, is dropped) plus a list of errors.
const mongoose = require('mongoose');
const { SEASONS } = require('../models/Destination');
const { STOP_TYPES, STATUSES } = require('../models/Itinerary');
const { mediaUrlError } = require('./cloudinary');

const LIMITS = { days: 30, stopsPerDay: 15, media: 20, stopMedia: 5 };
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function sanitizeItinerary(body, { guideId, partial }) {
  const errors = [];
  const err = (field, message) => errors.push({ field, message });
  const data = {};
  const has = (k) => body[k] !== undefined;

  const text = (src, key, field, { min = 0, max, required = false } = {}) => {
    if (src[key] === undefined || src[key] === null) {
      if (required) err(field, `${field} is required`);
      return undefined;
    }
    if (typeof src[key] !== 'string') return err(field, `${field} must be text`), undefined;
    const v = src[key].trim();
    if (required && !v) return err(field, `${field} is required`), undefined;
    if (v.length < min || v.length > max) {
      return err(field, `${field} must be ${min ? `${min}-` : 'at most '}${max} characters`), undefined;
    }
    return v;
  };

  const money = (src, key, field) => {
    if (src[key] === undefined) return undefined;
    if (src[key] === null) return null;
    const n = typeof src[key] === 'number' ? src[key] : NaN;
    if (!Number.isFinite(n) || n < 0 || n > 10000000) return err(field, `${field} must be a number, 0 or more`), undefined;
    return n;
  };

  const media = (list, field, max) => {
    if (!Array.isArray(list)) return err(field, `${field} must be a list`), undefined;
    if (list.length > max) return err(field, `${field} can have at most ${max} items`), undefined;
    const out = [];
    list.forEach((m, i) => {
      const f = `${field}[${i}]`;
      if (!isObj(m)) return err(f, 'Each media item must be an object');
      if (!['image', 'video'].includes(m.type)) return err(`${f}.type`, 'Media type must be image or video');
      if (typeof m.url !== 'string') return err(`${f}.url`, 'Media url is required');
      const urlError = mediaUrlError(m.url, m.type, guideId);
      if (urlError) return err(`${f}.url`, urlError);
      const caption = text(m, 'caption', `${f}.caption`, { max: 200 });
      out.push({ url: m.url, type: m.type, caption: caption || '' });
    });
    return out;
  };

  // ---- top level
  const title = text(body, 'title', 'title', { min: 3, max: 120, required: !partial });
  if (title !== undefined) data.title = title;
  for (const [key, max] of [['summary', 300], ['description', 3000]]) {
    const v = text(body, key, key, { max });
    if (v !== undefined) data[key] = v;
  }
  if (has('pricePerPerson')) {
    const v = money(body, 'pricePerPerson', 'pricePerPerson');
    if (v !== undefined) data.pricePerPerson = v;
  }
  if (has('status')) {
    if (!STATUSES.includes(body.status)) err('status', `status must be one of: ${STATUSES.join(', ')}`);
    else data.status = body.status;
  }
  if (has('bestSeason')) {
    if (!Array.isArray(body.bestSeason) || body.bestSeason.length > 4 || !body.bestSeason.every((s) => SEASONS.includes(s))) {
      err('bestSeason', `bestSeason must be a list of: ${SEASONS.join(', ')}`);
    } else data.bestSeason = [...new Set(body.bestSeason)];
  }
  if (has('media')) {
    const v = media(body.media, 'media', LIMITS.media);
    if (v) data.media = v;
  }

  // ---- days -> stops
  if (has('days')) {
    if (!Array.isArray(body.days)) err('days', 'days must be a list');
    else if (body.days.length > LIMITS.days) err('days', `An itinerary can have at most ${LIMITS.days} days`);
    else {
      data.days = [];
      body.days.forEach((day, di) => {
        const dp = `days[${di}]`;
        if (!isObj(day)) return err(dp, 'Each day must be an object');
        const out = {
          title: text(day, 'title', `${dp}.title`, { max: 120 }) || '',
          notes: text(day, 'notes', `${dp}.notes`, { max: 1000 }) || '',
          stops: [],
        };
        const stops = day.stops === undefined ? [] : day.stops;
        if (!Array.isArray(stops)) err(`${dp}.stops`, 'stops must be a list');
        else if (stops.length > LIMITS.stopsPerDay) err(`${dp}.stops`, `A day can have at most ${LIMITS.stopsPerDay} stops`);
        else {
          stops.forEach((stop, si) => {
            const sp = `${dp}.stops[${si}]`;
            if (!isObj(stop)) return err(sp, 'Each stop must be an object');
            if (!STOP_TYPES.includes(stop.type)) err(`${sp}.type`, `Stop type must be one of: ${STOP_TYPES.join(', ')}`);
            const s = {
              type: stop.type,
              name: text(stop, 'name', `${sp}.name`, { max: 120, required: true }),
              description: text(stop, 'description', `${sp}.description`, { max: 1000 }) || '',
              time: text(stop, 'time', `${sp}.time`, { max: 40 }) || '',
              address: text(stop, 'address', `${sp}.address`, { max: 200 }) || '',
              priceEstimate: money(stop, 'priceEstimate', `${sp}.priceEstimate`) ?? null,
              destination: null,
              media: [],
            };
            if (stop.destination !== undefined && stop.destination !== null) {
              if (stop.type !== 'place') err(`${sp}.destination`, 'Only "place" stops can link to a destination');
              else if (!mongoose.isValidObjectId(stop.destination)) err(`${sp}.destination`, 'Invalid destination id');
              else s.destination = String(stop.destination);
            }
            if (stop.media !== undefined) s.media = media(stop.media, `${sp}.media`, LIMITS.stopMedia) || [];
            out.stops.push(s);
          });
        }
        data.days.push(out);
      });
    }
  }

  return { data, errors };
}

module.exports = { sanitizeItinerary, LIMITS };
