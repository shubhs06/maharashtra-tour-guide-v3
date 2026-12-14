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
const day = (n) => new Date(Date.now() + n * 86400000);
const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: 'Passw0rdX' })).body;
const reg = async (b) => (await request(app).post('/api/auth/register').send({ password: 'Passw0rdX', ...b })).body;

let admin, admin2, t1, t2, g1, g2, g3, d1, d2;
const bk = {};

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  await Promise.all([User, Booking, Review, Favorite, Destination].map((m) => m.syncIndexes()));
  await User.create({ name: 'Root Admin', email: 'admin@t.com', password: 'Passw0rdX', role: 'admin' });
  await User.create({ name: 'Second Admin', email: 'admin2@t.com', password: 'Passw0rdX', role: 'admin' });
  admin = await login('admin@t.com');
  admin2 = await login('admin2@t.com');
  t1 = await reg({ name: 'Tina Tourist', email: 't1@t.com' });
  t2 = await reg({ name: 'Tom Tourist', email: 't2@t.com' });
  g1 = await reg({ name: 'Gita Guide', email: 'g1@t.com', role: 'guide', location: 'Pune', speciality: 'Forts' });
  g2 = await reg({ name: 'Gopal Guide', email: 'g2@t.com', role: 'guide', location: 'Mumbai', speciality: 'Food' });
  g3 = await reg({ name: 'Gauri Guide', email: 'g3@t.com', role: 'guide', location: 'Nashik', speciality: 'Temples' });

  const mk = (tourist, guide, status, offset) => Booking.create({ tourist: tourist.user.id, guide: guide.user.id, location: 'X', status, date: day(offset) });
  bk.g1pending = await mk(t1, g1, 'pending', 5);
  bk.g1pending2 = await mk(t2, g1, 'pending', 6);
  bk.g1accepted = await mk(t1, g1, 'accepted', 8);
  bk.g1past = await mk(t1, g1, 'accepted', -5);
  bk.g2accepted = await mk(t1, g2, 'accepted', 9);
  bk.g2accepted2 = await mk(t2, g2, 'accepted', 10);
  bk.g2rejected = await mk(t1, g2, 'rejected', 4);
  bk.g3cancelled = await mk(t2, g3, 'cancelled', 4);
  bk.t1past = await mk(t1, g2, 'accepted', -9);

  await Review.create({ guide: g1.user.id, tourist: t1.user.id, booking: bk.g1past._id, rating: 5, comment: 'Great' });
  await Review.create({ guide: g2.user.id, tourist: t1.user.id, booking: bk.t1past._id, rating: 3, comment: 'OK' });
  await Review.recalculate(g1.user.id);
  await Review.recalculate(g2.user.id);

  const dest = (name, category, extra = {}) => Destination.create({ name, shortDescription: 's', description: 'd', category, region: 'Konkan', district: 'X', ...extra });
  d1 = await dest('Fort A', 'fort', { isFeatured: true });
  d2 = await dest('Beach B', 'beach', { isActive: false });
  await dest('Fort C', 'fort');
  await Favorite.create({ user: t1.user.id, destination: d1._id });
  await Favorite.create({ user: t2.user.id, destination: d1._id });
  await Favorite.create({ user: t1.user.id, destination: d2._id });
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('RBAC: every /api/admin route is closed to anonymous, tourists and guides', async () => {
  const routes = [
    ['get', '/api/admin/stats'], ['get', '/api/admin/users'], ['get', `/api/admin/users/${t1.user.id}`],
    ['patch', `/api/admin/users/${t1.user.id}/status`], ['get', '/api/admin/bookings'], ['get', '/api/admin/reviews'],
  ];
  for (const [m, url] of routes) {
    assert.equal((await request(app)[m](url).send({ isActive: false })).status, 401, `anon ${url}`);
    assert.equal((await request(app)[m](url).set(auth(t1.token)).send({ isActive: false })).status, 403, `tourist ${url}`);
    assert.equal((await request(app)[m](url).set(auth(g1.token)).send({ isActive: false })).status, 403, `guide ${url}`);
  }
  assert.equal((await User.findById(t1.user.id)).isActive, true);
});

test('stats: exact numbers for the known fixture', async () => {
  const r = await request(app).get('/api/admin/stats').set(auth(admin.token));
  assert.equal(r.status, 200);
  const s = r.body;
  assert.deepEqual(s.users, { total: 7, tourists: 2, guides: 3, admins: 2, inactive: 0, newLast7Days: 7, newLast30Days: 7 });
  assert.deepEqual(s.destinations, { total: 3, active: 2, hidden: 1, featured: 1, byCategory: { fort: 2, beach: 1 } });
  assert.deepEqual(s.bookings, { total: 9, pending: 2, accepted: 5, rejected: 1, cancelled: 1, last30Days: 9 });
  assert.deepEqual(s.reviews, { total: 2, averageRating: 4 });
  // accepted: g1=2, g2=3  -> g2 first
  assert.deepEqual(s.topGuides.map((g) => [g.name, g.acceptedBookings]), [['Gopal Guide', 3], ['Gita Guide', 2]]);
  assert.equal(s.topGuides[0].ratingAverage, 3);
  assert.deepEqual(s.mostSavedDestinations.map((d) => [d.name, d.saves]), [['Fort A', 2], ['Beach B', 1]]);
});

test('stats on an empty system do not crash', async () => {
  await Promise.all([Booking, Review, Favorite, Destination].map((m) => m.deleteMany({})));
  const r = await request(app).get('/api/admin/stats').set(auth(admin.token));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.bookings, { total: 0, pending: 0, accepted: 0, rejected: 0, cancelled: 0, last30Days: 0 });
  assert.deepEqual(r.body.reviews, { total: 0, averageRating: 0 });
  assert.deepEqual(r.body.topGuides, []);
  assert.deepEqual(r.body.destinations.byCategory, {});
});

test('restore bookings/reviews/destinations for the remaining tests', async () => {
  const mk = (tourist, guide, status, offset) => Booking.create({ tourist: tourist.user.id, guide: guide.user.id, location: 'X', status, date: day(offset) });
  bk.g1pending = await mk(t1, g1, 'pending', 5);
  bk.g1pending2 = await mk(t2, g1, 'pending', 6);
  bk.g1accepted = await mk(t1, g1, 'accepted', 8);
  bk.g1past = await mk(t1, g1, 'accepted', -5);
  bk.g1rejected = await mk(t2, g1, 'rejected', 3);
  bk.t1pending = await mk(t1, g2, 'pending', 7);
  bk.t1accepted = await mk(t1, g2, 'accepted', 9);
  bk.t1rejected = await mk(t1, g2, 'rejected', 4);
  bk.t1past = await mk(t1, g3, 'accepted', -9);
  await Review.create({ guide: g1.user.id, tourist: t1.user.id, booking: bk.g1past._id, rating: 5, comment: 'Great' });
  await Review.create({ guide: g3.user.id, tourist: t1.user.id, booking: bk.t1past._id, rating: 2, comment: 'Meh' });
  assert.equal(await Booking.countDocuments(), 9);
});

test('users list: no passwords, filters, search, pagination, validation', async () => {
  const get = (q) => request(app).get('/api/admin/users').query(q).set(auth(admin.token));
  const all = await get({});
  assert.equal(all.status, 200);
  assert.equal(all.body.length, 7);
  assert.equal(all.headers['x-total-count'], '7');
  assert.ok(all.body.every((u) => u.password === undefined));
  assert.equal((await get({ role: 'guide' })).body.length, 3);
  assert.equal((await get({ role: 'admin' })).body.length, 2);
  assert.equal((await get({ status: 'inactive' })).body.length, 0);
  assert.equal((await get({ search: 'GITA' })).body.length, 1);
  assert.equal((await get({ search: 't2@t.com' })).body.length, 1);
  assert.equal((await get({ search: '.*' })).body.length, 0);
  const p = await get({ limit: 3, page: 3 });
  assert.equal(p.body.length, 1);
  assert.equal((await get({ role: 'wizard' })).status, 400);
  assert.equal((await get({ status: 'maybe' })).status, 400);
  assert.equal((await get({ limit: 500 })).status, 400);
});

test('user detail: profile + activity summary, 404 / 400', async () => {
  const r = await request(app).get(`/api/admin/users/${t1.user.id}`).set(auth(admin.token));
  assert.equal(r.status, 200);
  assert.equal(r.body.user.email, 't1@t.com');
  assert.equal(r.body.user.password, undefined);
  assert.deepEqual(r.body.activity, { bookingsAsTourist: 7, bookingsAsGuide: 0, reviewsWritten: 2, reviewsReceived: 0, favorites: 0 });
  const g = await request(app).get(`/api/admin/users/${g1.user.id}`).set(auth(admin.token));
  assert.equal(g.body.activity.bookingsAsGuide, 5);
  assert.equal(g.body.activity.reviewsReceived, 1);
  assert.equal((await request(app).get(`/api/admin/users/${new mongoose.Types.ObjectId()}`).set(auth(admin.token))).status, 404);
  assert.equal((await request(app).get('/api/admin/users/nope').set(auth(admin.token))).status, 400);
});

const setStatus = (token, id, body) => request(app).patch(`/api/admin/users/${id}/status`).set(auth(token)).send(body);

test('status: validation, cannot deactivate yourself or other admins', async () => {
  for (const bad of [{}, { isActive: 'false' }, { isActive: 0 }, { isActive: null }]) {
    assert.equal((await setStatus(admin.token, t2.user.id, bad)).status, 400, JSON.stringify(bad));
  }
  assert.equal((await setStatus(admin.token, 'nope', { isActive: false })).status, 400);
  assert.equal((await setStatus(admin.token, new mongoose.Types.ObjectId(), { isActive: false })).status, 404);
  const self = await setStatus(admin.token, admin.user.id, { isActive: false });
  assert.equal(self.status, 403);
  assert.match(self.body.message, /own account/);
  assert.equal((await setStatus(admin.token, admin2.user.id, { isActive: false })).status, 403);
  assert.equal(await User.countDocuments({ role: 'admin', isActive: true }), 2);
});

test('deactivate a GUIDE: locked out at once, hidden, pending bookings auto-rejected, others untouched', async () => {
  const r = await setStatus(admin.token, g1.user.id, { isActive: false });
  assert.equal(r.status, 200);
  assert.equal(r.body.user.isActive, false);
  assert.equal(r.body.affectedBookings, 2);

  const status = async (b) => (await Booking.findById(b._id)).status;
  assert.equal(await status(bk.g1pending), 'rejected');
  assert.equal(await status(bk.g1pending2), 'rejected');
  assert.equal(await status(bk.g1accepted), 'accepted');       // accepted ones are left for humans to sort out
  assert.equal(await status(bk.g1past), 'accepted');
  assert.equal(await status(bk.g1rejected), 'rejected');
  assert.equal(await status(bk.t1pending), 'pending');          // other guide's booking untouched

  assert.equal((await request(app).get('/api/auth/me').set(auth(g1.token))).status, 401);   // old token dead
  assert.equal((await request(app).post('/api/auth/login').send({ email: 'g1@t.com', password: 'Passw0rdX' })).status, 403);
  assert.equal((await request(app).get(`/api/guides/${g1.user.id}`)).status, 404);
  assert.equal((await request(app).get('/api/guides')).body.length, 2);
  assert.equal((await request(app).get('/api/admin/users').query({ status: 'inactive' }).set(auth(admin.token))).body.length, 1);
  // a new booking with them is impossible
  const nb = await request(app).post('/api/bookings').set(auth(t1.token)).send({ guideId: g1.user.id, date: day(20).toISOString().slice(0, 10), location: 'Pune' });
  assert.equal(nb.status, 404);
});

test('status change is idempotent; reactivation restores access but not the rejected bookings', async () => {
  const again = await setStatus(admin.token, g1.user.id, { isActive: false });
  assert.equal(again.status, 200);
  assert.equal(again.body.affectedBookings, 0);

  const re = await setStatus(admin.token, g1.user.id, { isActive: true });
  assert.equal(re.status, 200);
  assert.equal(re.body.user.isActive, true);
  assert.equal(re.body.affectedBookings, 0);
  assert.equal((await Booking.findById(bk.g1pending._id)).status, 'rejected');
  const l = await request(app).post('/api/auth/login').send({ email: 'g1@t.com', password: 'Passw0rdX' });
  assert.equal(l.status, 200);
  assert.equal((await request(app).get(`/api/guides/${g1.user.id}`)).status, 200);
});

test('deactivate a TOURIST: upcoming pending/accepted cancelled; past and rejected untouched', async () => {
  // t1 currently has: g2 pending(+7), g2 accepted(+9), g1 accepted(+8), g2 rejected, two past accepted
  const r = await setStatus(admin.token, t1.user.id, { isActive: false });
  assert.equal(r.status, 200);
  assert.equal(r.body.affectedBookings, 3);
  const status = async (b) => (await Booking.findById(b._id)).status;
  assert.equal(await status(bk.t1pending), 'cancelled');
  assert.equal(await status(bk.t1accepted), 'cancelled');
  assert.equal(await status(bk.g1accepted), 'cancelled');
  assert.equal(await status(bk.t1rejected), 'rejected');
  assert.equal(await status(bk.g1past), 'accepted');
  assert.equal(await status(bk.t1past), 'accepted');
  assert.equal((await request(app).get('/api/bookings/my-bookings').set(auth(t1.token))).status, 401);
  // their existing reviews stay (history is preserved)
  assert.equal(await Review.countDocuments({ tourist: t1.user.id }), 2);
});

test('admin bookings list: filters, populated names, pagination, validation', async () => {
  const get = (q) => request(app).get('/api/admin/bookings').query(q).set(auth(admin.token));
  const all = await get({});
  assert.equal(all.status, 200);
  assert.equal(all.body.length, 9);
  assert.equal(all.headers['x-total-count'], '9');
  assert.ok(all.body[0].tourist.name && all.body[0].guide.name);
  assert.equal((await get({ status: 'cancelled' })).body.length, 3);
  assert.equal((await get({ status: 'pending' })).body.length, 0);
  assert.equal((await get({ guide: g1.user.id })).body.length, 5);
  assert.equal((await get({ tourist: t2.user.id })).body.length, 2);
  assert.equal((await get({ guide: g1.user.id, status: 'accepted' })).body.length, 1);
  assert.equal((await get({ limit: 4, page: 3 })).body.length, 1);
  assert.equal((await get({ status: 'nope' })).status, 400);
  assert.equal((await get({ guide: 'bad' })).status, 400);
});

test('admin reviews list + moderation via DELETE /api/reviews/:id updates the guide rating', async () => {
  const get = (q) => request(app).get('/api/admin/reviews').query(q).set(auth(admin.token));
  const all = await get({});
  assert.equal(all.body.length, 2);
  assert.equal(all.headers['x-total-count'], '2');
  assert.ok(all.body[0].tourist.email && all.body[0].guide.name);
  assert.equal((await get({ rating: 2 })).body.length, 1);
  assert.equal((await get({ guide: g1.user.id })).body.length, 1);
  assert.equal((await get({ rating: 9 })).status, 400);

  const low = (await get({ rating: 2 })).body[0];
  await Review.recalculate(g3.user.id);
  assert.equal((await User.findById(g3.user.id)).ratingCount, 1);
  const del = await request(app).delete(`/api/reviews/${low._id}`).set(auth(admin.token));
  assert.equal(del.status, 200);
  const g = await User.findById(g3.user.id);
  assert.equal(g.ratingCount, 0);
  assert.equal(g.ratingAverage, 0);
  assert.equal((await get({})).body.length, 1);
});

test('second admin can also manage users; destination admin routes still work for admins', async () => {
  const r = await setStatus(admin2.token, t2.user.id, { isActive: false });
  assert.equal(r.status, 200);
  const reactivate = await setStatus(admin2.token, t2.user.id, { isActive: true });
  assert.equal(reactivate.body.user.isActive, true);
  const hidden = await request(app).get('/api/destinations/admin/all').set(auth(admin2.token));
  assert.equal(hidden.status, 200);
});
