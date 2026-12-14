process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.CLOUDINARY_CLOUD_NAME = 'testcloud';
process.env.CLOUDINARY_API_KEY = '123456789';
process.env.CLOUDINARY_API_SECRET = 'abcd';
const MONGO = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/mtg_test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Booking = require('../models/Booking');
const Itinerary = require('../models/Itinerary');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const reg = async (b) => (await request(app).post('/api/auth/register').send({ password: 'Passw0rdX', ...b })).body;
const date = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

let admin, t1, t2, g1, g2, pub1, pub2, draft1;

const createItin = async (guide, body) => (await request(app).post('/api/itineraries').set(auth(guide.token)).send(body)).body;
const book = (token, body) => request(app).post('/api/bookings').set(auth(token)).send({ location: 'Pune', ...body });
const moderate = (token, id, body) => request(app).patch(`/api/admin/itineraries/${id}/moderation`).set(auth(token)).send(body);

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  await Promise.all([User, Booking, Itinerary].map((m) => m.syncIndexes()));
  await User.create({ name: 'Admin', email: 'admin@t.com', password: 'Passw0rdX', role: 'admin' });
  admin = (await request(app).post('/api/auth/login').send({ email: 'admin@t.com', password: 'Passw0rdX' })).body;
  t1 = await reg({ name: 'Tina', email: 't1@t.com' });
  t2 = await reg({ name: 'Tom', email: 't2@t.com' });
  g1 = await reg({ name: 'Guide One', email: 'g1@t.com', role: 'guide', location: 'Pune', speciality: 'Forts' });
  g2 = await reg({ name: 'Guide Two', email: 'g2@t.com', role: 'guide', location: 'Mumbai', speciality: 'Food' });
  const stops = [{ days: [{ title: 'D1', stops: [{ type: 'place', name: 'Fort' }] }] }][0];
  pub1 = await createItin(g1, { title: 'Fort weekend', status: 'published', ...stops });
  pub2 = await createItin(g2, { title: 'Mumbai bites', status: 'published', ...stops });
  draft1 = await createItin(g1, { title: 'Unfinished draft', ...stops });
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

// ---------------------------------------------------------------- booking an itinerary
test('book an itinerary: stored with a title snapshot, visible to both tourist and guide', async () => {
  const r = await book(t1.token, { guideId: g1.user.id, itineraryId: pub1._id, date: date(10), message: 'Please show us the sunrise' });
  assert.equal(r.status, 201);
  assert.equal(r.body.itinerary, pub1._id);
  assert.equal(r.body.itineraryTitle, 'Fort weekend');

  const mine = await request(app).get('/api/bookings/my-bookings').set(auth(t1.token));
  assert.equal(mine.body[0].itinerary.title, 'Fort weekend');
  assert.equal(mine.body[0].itinerary.durationDays, 1);
  const req = await request(app).get('/api/bookings/requests').set(auth(g1.token));
  assert.equal(req.body[0].itinerary.title, 'Fort weekend');
  assert.equal(req.body[0].itineraryTitle, 'Fort weekend');
  const adm = await request(app).get('/api/admin/bookings').set(auth(admin.token));
  assert.equal(adm.status, 200);
});

test('booking without an itinerary still works (plain guide booking)', async () => {
  const r = await book(t1.token, { guideId: g1.user.id, date: date(11) });
  assert.equal(r.status, 201);
  assert.equal(r.body.itinerary, null);
  assert.equal(r.body.itineraryTitle, '');
  const withNull = await book(t1.token, { guideId: g1.user.id, itineraryId: null, date: date(12) });
  assert.equal(withNull.status, 201);
});

test('book an itinerary: must exist, be public, and belong to the chosen guide', async () => {
  const b = (body) => book(t2.token, { date: date(20), ...body });
  assert.equal((await b({ guideId: g1.user.id, itineraryId: 'nope' })).status, 400);
  assert.equal((await b({ guideId: g1.user.id, itineraryId: String(new mongoose.Types.ObjectId()) })).status, 404);
  assert.equal((await b({ guideId: g1.user.id, itineraryId: draft1._id })).status, 404);        // drafts can't be booked
  const wrong = await b({ guideId: g1.user.id, itineraryId: pub2._id });                       // g2's plan with g1
  assert.equal(wrong.status, 400);
  assert.match(wrong.body.message, /different guide/);
  assert.equal(await Booking.countDocuments({ tourist: t2.user.id }), 0);
  // roles unchanged: only tourists book
  assert.equal((await book(g2.token, { guideId: g1.user.id, itineraryId: pub1._id, date: date(20) })).status, 403);
});

test('booking history survives the itinerary being edited or deleted', async () => {
  const temp = await createItin(g1, { title: 'Temporary plan', status: 'published', days: [{ stops: [{ type: 'food', name: 'Misal' }] }] });
  const r = await book(t2.token, { guideId: g1.user.id, itineraryId: temp._id, date: date(30) });
  assert.equal(r.status, 201);
  await request(app).put(`/api/itineraries/${temp._id}`).set(auth(g1.token)).send({ title: 'Renamed later' });
  await request(app).delete(`/api/itineraries/${temp._id}`).set(auth(g1.token));
  const mine = await request(app).get('/api/bookings/my-bookings').set(auth(t2.token));
  assert.equal(mine.status, 200);
  const bk = mine.body.find((x) => x._id === r.body._id);
  assert.equal(bk.itinerary, null);                         // link is gone...
  assert.equal(bk.itineraryTitle, 'Temporary plan');        // ...but the tourist still sees what they booked
});

// ---------------------------------------------------------------- admin moderation
test('moderation: admin only, validated, reason required when hiding', async () => {
  const id = pub1._id;
  assert.equal((await request(app).patch(`/api/admin/itineraries/${id}/moderation`).send({ hidden: true, reason: 'x y z' })).status, 401);
  assert.equal((await moderate(t1.token, id, { hidden: true, reason: 'Off topic' })).status, 403);
  assert.equal((await moderate(g1.token, id, { hidden: true, reason: 'Off topic' })).status, 403);     // guides can't moderate themselves
  assert.equal((await moderate(admin.token, id, {})).status, 400);
  assert.equal((await moderate(admin.token, id, { hidden: 'true', reason: 'Off topic' })).status, 400);
  assert.equal((await moderate(admin.token, id, { hidden: true })).status, 400);
  assert.equal((await moderate(admin.token, id, { hidden: true, reason: 'ab' })).status, 400);
  assert.equal((await moderate(admin.token, id, { hidden: true, reason: 'x'.repeat(501) })).status, 400);
  assert.equal((await moderate(admin.token, id, { hidden: true, reason: 12345 })).status, 400);
  assert.equal((await moderate(admin.token, 'bad', { hidden: true, reason: 'Off topic' })).status, 400);
  assert.equal((await moderate(admin.token, new mongoose.Types.ObjectId(), { hidden: true, reason: 'Off topic' })).status, 404);
  assert.equal((await Itinerary.findById(id)).hiddenByAdmin, false);
});

test('hiding: gone from every public view and from new bookings; owner sees it + reason; data kept', async () => {
  const r = await moderate(admin.token, pub1._id, { hidden: true, reason: '  Promotes a non-tourism business  ' });
  assert.equal(r.status, 200);
  assert.equal(r.body.hiddenByAdmin, true);
  assert.equal(r.body.moderationReason, 'Promotes a non-tourism business');
  assert.ok(r.body.moderatedAt);
  assert.equal(r.body.moderatedBy, undefined);                 // not exposed

  assert.deepEqual((await request(app).get('/api/itineraries')).body.map((i) => i.title), ['Mumbai bites']);
  assert.equal((await request(app).get('/api/itineraries').query({ guide: g1.user.id })).body.length, 0);
  assert.equal((await request(app).get(`/api/itineraries/${pub1._id}`)).status, 404);
  assert.equal((await request(app).get(`/api/itineraries/${pub1._id}`).set(auth(t1.token))).status, 404);
  assert.equal((await request(app).get(`/api/itineraries/${pub1._id}`).set(auth(g2.token))).status, 404);
  // new bookings on it are blocked
  assert.equal((await book(t2.token, { guideId: g1.user.id, itineraryId: pub1._id, date: date(40) })).status, 404);

  // the owner can still see it, with the reason, so they know what to fix
  const own = await request(app).get(`/api/itineraries/${pub1._id}`).set(auth(g1.token));
  assert.equal(own.status, 200);
  assert.equal(own.body.hiddenByAdmin, true);
  assert.equal(own.body.moderationReason, 'Promotes a non-tourism business');
  assert.equal(own.body.moderatedBy, undefined);                // admin identity stays internal
  assert.ok(await Itinerary.findById(pub1._id).select('+moderatedBy').then((d) => String(d.moderatedBy) === admin.user.id));   // ...but is recorded for auditing
  const mine = await request(app).get('/api/itineraries/mine').set(auth(g1.token));
  assert.equal(mine.body.find((i) => i._id === pub1._id).hiddenByAdmin, true);
  assert.equal((await request(app).get(`/api/itineraries/${pub1._id}`).set(auth(admin.token))).status, 200);

  // existing bookings are untouched
  assert.equal(await Booking.countDocuments({ itinerary: pub1._id }), 1);
});

test('a guide cannot un-hide their own itinerary (neither by editing nor by re-publishing)', async () => {
  const put = (body) => request(app).put(`/api/itineraries/${pub1._id}`).set(auth(g1.token)).send(body);
  const r = await put({ hiddenByAdmin: false, moderationReason: '', moderatedAt: null, status: 'published', title: 'Cleaned up title' });
  assert.equal(r.status, 200);
  assert.equal(r.body.title, 'Cleaned up title');             // they may fix the content...
  assert.equal(r.body.hiddenByAdmin, true);                   // ...but only an admin can restore it
  assert.equal((await request(app).get(`/api/itineraries/${pub1._id}`)).status, 404);
  await put({ status: 'draft' });
  await put({ status: 'published' });
  assert.equal((await request(app).get('/api/itineraries')).body.length, 1);
});

test('admin list: hidden filter and moderation fields; stats count hidden plans', async () => {
  const get = (q) => request(app).get('/api/admin/itineraries').query(q).set(auth(admin.token));
  const hidden = await get({ hidden: 'true' });
  assert.deepEqual(hidden.body.map((i) => i.title), ['Cleaned up title']);
  assert.equal(hidden.body[0].moderationReason, 'Promotes a non-tourism business');
  assert.equal((await get({ hidden: 'false' })).body.length, 2);
  assert.equal((await get({})).body.length, 3);
  assert.equal((await get({ hidden: 'maybe' })).status, 400);
  const stats = await request(app).get('/api/admin/stats').set(auth(admin.token));
  assert.equal(stats.body.itineraries.hidden, 1);
  assert.equal(stats.body.itineraries.published, 2);
});

test('restore: visible again, reason cleared; hiding again updates the reason; admin can also hide drafts', async () => {
  const restored = await moderate(admin.token, pub1._id, { hidden: false, reason: 'ignored' });
  assert.equal(restored.status, 200);
  assert.equal(restored.body.hiddenByAdmin, false);
  assert.equal(restored.body.moderationReason, '');
  assert.equal((await request(app).get(`/api/itineraries/${pub1._id}`)).status, 200);
  assert.equal((await request(app).get('/api/itineraries')).body.length, 2);
  assert.equal((await book(t2.token, { guideId: g1.user.id, itineraryId: pub1._id, date: date(50) })).status, 201);

  await moderate(admin.token, pub1._id, { hidden: true, reason: 'First reason' });
  const again = await moderate(admin.token, pub1._id, { hidden: true, reason: 'Updated reason' });
  assert.equal(again.body.moderationReason, 'Updated reason');
  await moderate(admin.token, pub1._id, { hidden: false });

  const d = await moderate(admin.token, draft1._id, { hidden: true, reason: 'Spam content' });
  assert.equal(d.status, 200);
});

test('legacy itineraries saved before the moderation fields existed are still public', async () => {
  const g = await User.findById(g2.user.id);
  const { insertedId } = await Itinerary.collection.insertOne({
    guide: g._id, title: 'Old itinerary', status: 'published', summary: '', description: '', bestSeason: [],
    media: [], days: [{ title: '', notes: '', stops: [{ type: 'place', name: 'Old fort' }] }], durationDays: 1,
    createdAt: new Date(), updatedAt: new Date(),
  });
  const list = await request(app).get('/api/itineraries');
  assert.ok(list.body.some((i) => i.title === 'Old itinerary'));
  assert.equal((await request(app).get(`/api/itineraries/${insertedId}`)).status, 200);
  assert.equal((await request(app).get('/api/admin/itineraries').query({ hidden: 'false' }).set(auth(admin.token))).body.some((i) => i.title === 'Old itinerary'), true);
});

test('admin can still delete irregular content outright', async () => {
  const del = await request(app).delete(`/api/itineraries/${draft1._id}`).set(auth(admin.token));
  assert.equal(del.status, 200);
  assert.equal(await Itinerary.countDocuments({ _id: draft1._id }), 0);
});
