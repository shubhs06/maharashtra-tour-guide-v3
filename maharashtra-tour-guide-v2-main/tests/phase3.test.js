process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
const MONGO = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/mtg_test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const Favorite = require('../models/Favorite');
const Destination = require('../models/Destination');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const reg = async (b) => (await request(app).post('/api/auth/register').send({ password: 'Passw0rdX', ...b })).body;

let admin, t1, t2, g1, g2;

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  await Promise.all([User, Booking, Review, Favorite, Destination].map((m) => m.syncIndexes()));
  await User.create({ name: 'Admin', email: 'admin@t.com', password: 'Passw0rdX', role: 'admin' });
  admin = (await request(app).post('/api/auth/login').send({ email: 'admin@t.com', password: 'Passw0rdX' })).body;
  t1 = await reg({ name: 'Tina', email: 't1@t.com' });
  t2 = await reg({ name: 'Tom', email: 't2@t.com' });
  g1 = await reg({ name: 'Gita', email: 'g1@t.com', role: 'guide', location: 'Pune', speciality: 'Forts' });
  g2 = await reg({ name: 'Gopal', email: 'g2@t.com', role: 'guide', location: 'Mumbai', speciality: 'Food' });
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

// ---------------- bookings: duplicates + cancel ----------------
let b1;
test('duplicate booking: same tourist+guide+day blocked while active, allowed other day / other guide', async () => {
  const book = (guide, date) => request(app).post('/api/bookings').set(auth(t1.token))
    .send({ guideId: guide.user.id, date, location: 'Pune' });
  const first = await book(g1, day(5));
  assert.equal(first.status, 201);
  b1 = first.body;
  assert.equal((await book(g1, day(5))).status, 409);
  // same day, different time string still counts as the same day
  assert.equal((await book(g1, day(5) + 'T15:00:00Z')).status, 409);
  assert.equal((await book(g1, day(6))).status, 201);
  assert.equal((await book(g2, day(5))).status, 201);
  // another tourist can book the same guide/day
  const other = await request(app).post('/api/bookings').set(auth(t2.token)).send({ guideId: g1.user.id, date: day(5), location: 'Pune' });
  assert.equal(other.status, 201);
});

test('cancel: owner only, tourist role only, validates id, frees the slot', async () => {
  const url = `/api/bookings/${b1._id}/cancel`;
  assert.equal((await request(app).put(url)).status, 401);
  assert.equal((await request(app).put(url).set(auth(g1.token))).status, 403);        // guides can't cancel
  assert.equal((await request(app).put(url).set(auth(t2.token))).status, 404);        // someone else's booking
  assert.equal((await request(app).put('/api/bookings/xyz/cancel').set(auth(t1.token))).status, 400);
  const ok = await request(app).put(url).set(auth(t1.token));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.status, 'cancelled');
  assert.equal((await request(app).put(url).set(auth(t1.token))).status, 409);        // already cancelled
  // guide can no longer accept a cancelled booking
  const acc = await request(app).put(`/api/bookings/${b1._id}/status`).set(auth(g1.token)).send({ status: 'accepted' });
  assert.equal(acc.status, 409);
  // slot is free again
  const again = await request(app).post('/api/bookings').set(auth(t1.token)).send({ guideId: g1.user.id, date: day(5), location: 'Pune' });
  assert.equal(again.status, 201);
});

test('cancel: rejected bookings and past tours cannot be cancelled; accepted upcoming can', async () => {
  const mk = (over) => Booking.create({ tourist: t1.user.id, guide: g2.user.id, location: 'X', date: new Date(day(20)), ...over });
  const rejected = await mk({ status: 'rejected' });
  const past = await mk({ status: 'accepted', date: new Date(day(-3)) });
  const upcoming = await mk({ status: 'accepted' });
  assert.equal((await request(app).put(`/api/bookings/${rejected._id}/cancel`).set(auth(t1.token))).status, 409);
  assert.equal((await request(app).put(`/api/bookings/${past._id}/cancel`).set(auth(t1.token))).status, 409);
  assert.equal((await request(app).put(`/api/bookings/${upcoming._id}/cancel`).set(auth(t1.token))).status, 200);
});

// ---------------- reviews ----------------
const review = (token, guide, body) => request(app).post(`/api/guides/${guide.user.id}/reviews`).set(auth(token)).send(body);
let pastA, pastB, r1;

test('review eligibility: needs an ACCEPTED, PAST booking with THAT guide', async () => {
  // t2 has only an upcoming pending booking with g1 (made earlier)
  assert.equal((await review(t2.token, g1, { rating: 5 })).status, 403);
  // accepted but upcoming
  await Booking.create({ tourist: t2.user.id, guide: g1.user.id, location: 'X', date: new Date(day(9)), status: 'accepted' });
  assert.equal((await review(t2.token, g1, { rating: 5 })).status, 403);
  // past but only pending / rejected / cancelled
  for (const status of ['pending', 'rejected', 'cancelled']) {
    await Booking.create({ tourist: t2.user.id, guide: g1.user.id, location: 'X', date: new Date(day(-10)), status });
  }
  assert.equal((await review(t2.token, g1, { rating: 5 })).status, 403);
  // past + accepted but with a DIFFERENT guide
  await Booking.create({ tourist: t2.user.id, guide: g2.user.id, location: 'X', date: new Date(day(-10)), status: 'accepted' });
  assert.equal((await review(t2.token, g1, { rating: 5 })).status, 403);
  // roles / auth
  assert.equal((await request(app).post(`/api/guides/${g1.user.id}/reviews`).send({ rating: 5 })).status, 401);
  assert.equal((await review(g2.token, g1, { rating: 5 })).status, 403);
  assert.equal((await review(admin.token, g1, { rating: 5 })).status, 403);
});

test('review: create after a completed tour, updates guide rating, one review per tour', async () => {
  pastA = await Booking.create({ tourist: t1.user.id, guide: g1.user.id, location: 'X', date: new Date(day(-7)), status: 'accepted' });
  pastB = await Booking.create({ tourist: t1.user.id, guide: g1.user.id, location: 'X', date: new Date(day(-2)), status: 'accepted' });

  for (const bad of [{}, { rating: 0 }, { rating: 6 }, { rating: 3.5 }, { rating: 'great' }, { rating: 4, comment: 'x'.repeat(1001) }]) {
    assert.equal((await review(t1.token, g1, bad)).status, 400, JSON.stringify(bad).slice(0, 40));
  }
  assert.equal((await review(t1.token, { user: { id: 'nope' } }, { rating: 5 })).status, 400);
  assert.equal((await review(t1.token, { user: { id: new mongoose.Types.ObjectId() } }, { rating: 5 })).status, 404);

  const first = await review(t1.token, g1, { rating: 5, comment: 'Brilliant fort tour', tourist: 'hack', guide: 'hack' });
  assert.equal(first.status, 201);
  assert.equal(first.body.tourist.name, 'Tina');
  assert.equal(String(first.body.guide), g1.user.id);
  r1 = first.body;
  let g = await User.findById(g1.user.id);
  assert.equal(g.ratingAverage, 5);
  assert.equal(g.ratingCount, 1);

  // second completed tour -> second review allowed
  const second = await review(t1.token, g1, { rating: 4 });
  assert.equal(second.status, 201);
  g = await User.findById(g1.user.id);
  assert.equal(g.ratingAverage, 4.5);
  assert.equal(g.ratingCount, 2);

  // no more unreviewed completed tours
  assert.equal((await review(t1.token, g1, { rating: 1 })).status, 409);
  assert.equal(await Review.countDocuments({ guide: g1.user.id }), 2);
});

test('rating average is rounded to 1 decimal', async () => {
  await Booking.create({ tourist: t2.user.id, guide: g1.user.id, location: 'X', date: new Date(day(-4)), status: 'accepted' });
  const r = await review(t2.token, g1, { rating: 4 });
  assert.equal(r.status, 201);
  const g = await User.findById(g1.user.id);
  assert.equal(g.ratingCount, 3);
  assert.equal(g.ratingAverage, 4.3);   // (5+4+4)/3 = 4.333
});

test('list reviews: public, newest first, paginated, tourist name only', async () => {
  const r = await request(app).get(`/api/guides/${g1.user.id}/reviews`);
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 3);
  assert.equal(r.headers['x-total-count'], '3');
  assert.deepEqual(Object.keys(r.body[0].tourist).sort(), ['_id', 'name']);
  const p = await request(app).get(`/api/guides/${g1.user.id}/reviews`).query({ limit: 2, page: 2 });
  assert.equal(p.body.length, 1);
  assert.equal((await request(app).get('/api/guides/bad/reviews')).status, 400);
  assert.equal((await request(app).get(`/api/guides/${t1.user.id}/reviews`)).status, 404);
  assert.equal((await request(app).get(`/api/guides/${g2.user.id}/reviews`)).body.length, 0);
});

test('guide listing exposes ratings and sorts best-rated first', async () => {
  const r = await request(app).get('/api/guides');
  assert.equal(r.body[0].name, 'Gita');
  assert.equal(r.body[0].ratingAverage, 4.3);
  assert.equal(r.body[0].ratingCount, 3);
});

test('my-bookings: reviewed / canReview flags', async () => {
  // t1 has pastA + pastB, both reviewed; plus upcoming ones
  const r = await request(app).get('/api/bookings/my-bookings').set(auth(t1.token));
  assert.equal(r.status, 200);
  const byId = Object.fromEntries(r.body.map((b) => [b._id, b]));
  assert.equal(byId[pastA._id].reviewed, true);
  assert.equal(byId[pastA._id].canReview, false);
  assert.equal(byId[pastA._id].guide.name, 'Gita');
  // a fresh completed tour with g2 -> canReview true
  const fresh = await Booking.create({ tourist: t1.user.id, guide: g2.user.id, location: 'X', date: new Date(day(-1)), status: 'accepted' });
  const r2 = await request(app).get('/api/bookings/my-bookings').set(auth(t1.token));
  const f = r2.body.find((b) => b._id === String(fresh._id));
  assert.equal(f.reviewed, false);
  assert.equal(f.canReview, true);
  // upcoming accepted booking is not reviewable
  const up = r2.body.find((b) => b.status === 'cancelled');
  assert.equal(up.canReview, false);
});

test('edit review: author only; recalculates rating; validation', async () => {
  const url = `/api/reviews/${r1._id}`;
  assert.equal((await request(app).put(url).send({ rating: 1 })).status, 401);
  assert.equal((await request(app).put(url).set(auth(t2.token)).send({ rating: 1 })).status, 403);
  assert.equal((await request(app).put(url).set(auth(g1.token)).send({ rating: 1 })).status, 403);
  assert.equal((await request(app).put(url).set(auth(t1.token)).send({})).status, 400);
  assert.equal((await request(app).put(url).set(auth(t1.token)).send({ rating: 9 })).status, 400);
  const ok = await request(app).put(url).set(auth(t1.token)).send({ rating: 3, comment: 'Changed my mind', guide: g2.user.id });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.rating, 3);
  assert.equal(String(ok.body.guide), g1.user.id);          // can't move a review to another guide
  const g = await User.findById(g1.user.id);
  assert.equal(g.ratingAverage, 3.7);                        // (3+4+4)/3
  assert.equal((await request(app).put('/api/reviews/' + new mongoose.Types.ObjectId()).set(auth(t1.token)).send({ rating: 2 })).status, 404);
});

test('delete review: author or admin; others forbidden; rating recalculated down to zero', async () => {
  const all = await Review.find({ guide: g1.user.id });
  const mine = all.find((r) => String(r.tourist) === t1.user.id);
  assert.equal((await request(app).delete(`/api/reviews/${mine._id}`).set(auth(t2.token))).status, 403);
  assert.equal((await request(app).delete(`/api/reviews/${mine._id}`).set(auth(g1.token))).status, 403);
  assert.equal((await request(app).delete(`/api/reviews/${mine._id}`).set(auth(t1.token))).status, 200);
  assert.equal((await User.findById(g1.user.id)).ratingCount, 2);
  const rest = await Review.find({ guide: g1.user.id });
  for (const r of rest) {
    assert.equal((await request(app).delete(`/api/reviews/${r._id}`).set(auth(admin.token))).status, 200);   // admin moderation
  }
  const g = await User.findById(g1.user.id);
  assert.equal(g.ratingAverage, 0);
  assert.equal(g.ratingCount, 0);
  assert.equal((await request(app).delete(`/api/reviews/${mine._id}`).set(auth(t1.token))).status, 404);
  // after deleting, the freed tour can be reviewed again
  assert.equal((await review(t1.token, g1, { rating: 2 })).status, 201);
});

// ---------------- favorites ----------------
let d1, d2;
test('favorites: tourist-only, idempotent add/remove, list excludes hidden destinations', async () => {
  const mk = async (name) => (await Destination.create({
    name, shortDescription: 's', description: 'd', category: 'fort', region: 'Konkan', district: 'X',
  }));
  d1 = await mk('Fort One');
  d2 = await mk('Fort Two');
  const put = (token, id) => request(app).put(`/api/favorites/${id}`).set(auth(token));

  assert.equal((await request(app).get('/api/favorites')).status, 401);
  assert.equal((await put(g1.token, d1._id)).status, 403);
  assert.equal((await request(app).get('/api/favorites').set(auth(admin.token))).status, 403);
  assert.equal((await put(t1.token, 'bad')).status, 400);
  assert.equal((await put(t1.token, new mongoose.Types.ObjectId())).status, 404);

  assert.deepEqual((await put(t1.token, d1._id)).body, { favorited: true });
  assert.equal((await put(t1.token, d1._id)).status, 200);          // idempotent
  await put(t1.token, d2._id);
  assert.equal(await Favorite.countDocuments({ user: t1.user.id }), 2);

  const list = await request(app).get('/api/favorites').set(auth(t1.token));
  assert.deepEqual(list.body.map((d) => d.name), ['Fort Two', 'Fort One']);     // newest first
  assert.deepEqual((await request(app).get('/api/favorites').set(auth(t2.token))).body, []); // per-user

  await Destination.findByIdAndUpdate(d2._id, { isActive: false });
  assert.deepEqual((await request(app).get('/api/favorites').set(auth(t1.token))).body.map((d) => d.name), ['Fort One']);
  assert.equal((await put(t1.token, d2._id)).status, 404);          // hidden can't be newly favorited

  const del = await request(app).delete(`/api/favorites/${d1._id}`).set(auth(t1.token));
  assert.deepEqual(del.body, { favorited: false });
  assert.equal((await request(app).delete(`/api/favorites/${d1._id}`).set(auth(t1.token))).status, 200); // idempotent
  assert.deepEqual((await request(app).get('/api/favorites').set(auth(t1.token))).body, []);
});
