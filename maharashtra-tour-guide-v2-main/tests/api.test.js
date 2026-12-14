// Integration tests. Requires a running MongoDB (default: mongodb://127.0.0.1:27017).
// Run with: npm test      (uses a throwaway database: mtg_test)
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
const MONGO = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/mtg_test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');

const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const auth = (t) => ({ Authorization: `Bearer ${t}` });

const guideBody = (n) => ({
  name: `Guide ${n}`, email: `guide${n}@t.com`, password: 'Passw0rdX', role: 'guide',
  location: 'Pune', speciality: 'Forts', experience: '5', bio: 'hi',
});
const touristBody = (n) => ({ name: `Tourist ${n}`, email: `tourist${n}@t.com`, password: 'Passw0rdX' });

let guide1, guide2, tourist1, admin;

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  await User.syncIndexes();
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('register: tourist, guide; password never returned', async () => {
  const t = await request(app).post('/api/auth/register').send(touristBody(1));
  assert.equal(t.status, 201);
  assert.equal(t.body.user.role, 'tourist');
  assert.ok(t.body.token);
  assert.equal(t.body.user.password, undefined);
  tourist1 = t.body;

  const g1 = await request(app).post('/api/auth/register').send(guideBody(1));
  assert.equal(g1.status, 201);
  guide1 = g1.body;
  const g2 = await request(app).post('/api/auth/register').send(guideBody(2));
  guide2 = g2.body;
});

test('register: cannot self-assign admin role', async () => {
  const r = await request(app).post('/api/auth/register').send({ ...touristBody(9), role: 'admin' });
  assert.equal(r.status, 400);
  assert.equal(await User.countDocuments({ role: 'admin' }), 0);
});

test('register: validation (weak password, bad email, guide w/o location, duplicate)', async () => {
  let r = await request(app).post('/api/auth/register').send({ ...touristBody(5), password: 'short' });
  assert.equal(r.status, 400);
  r = await request(app).post('/api/auth/register').send({ ...touristBody(5), password: 'allletters' });
  assert.equal(r.status, 400);
  r = await request(app).post('/api/auth/register').send({ ...touristBody(5), email: 'nope' });
  assert.equal(r.status, 400);
  r = await request(app).post('/api/auth/register').send({ ...guideBody(7), location: '' });
  assert.equal(r.status, 400);
  r = await request(app).post('/api/auth/register').send(touristBody(1));
  assert.equal(r.status, 409);
});

test('register: tourist sending guide fields does not store them (frontend sends them)', async () => {
  const r = await request(app).post('/api/auth/register').send({
    ...touristBody(6), location: 'Pune', speciality: 'Hacks', experience: 40, bio: 'x',
  });
  assert.equal(r.status, 201);
  const stored = await User.findOne({ email: 'tourist6@t.com' });
  assert.equal(stored.location, '');
  assert.equal(stored.speciality, '');
  assert.equal(stored.experience, 0);
});

test('login: success, wrong password, unknown user share one message', async () => {
  const ok = await request(app).post('/api/auth/login').send({ email: 'tourist1@t.com', password: 'Passw0rdX' });
  assert.equal(ok.status, 200);
  const bad = await request(app).post('/api/auth/login').send({ email: 'tourist1@t.com', password: 'wrong' });
  const none = await request(app).post('/api/auth/login').send({ email: 'ghost@t.com', password: 'Passw0rdX' });
  assert.equal(bad.status, 400);
  assert.equal(none.status, 400);
  assert.equal(bad.body.message, none.body.message);
});

test('auth middleware: missing/invalid token -> 401; /me works', async () => {
  assert.equal((await request(app).get('/api/auth/me')).status, 401);
  assert.equal((await request(app).get('/api/auth/me').set(auth('garbage'))).status, 401);
  const me = await request(app).get('/api/auth/me').set(auth(tourist1.token));
  assert.equal(me.status, 200);
  assert.equal(me.body.email, 'tourist1@t.com');
  assert.equal(me.body.password, undefined);
});

test('guides: list is public, hides password, supports search', async () => {
  const r = await request(app).get('/api/guides');
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 2);
  assert.ok(r.body.every((g) => g.password === undefined && g.role === 'guide'));
  assert.equal(r.headers['x-total-count'], '2');
  const s = await request(app).get('/api/guides').query({ search: 'guide 1' });
  assert.equal(s.body.length, 1);
  // regex injection attempt must not blow up or match everything
  const inj = await request(app).get('/api/guides').query({ search: '.*' });
  assert.equal(inj.status, 200);
  assert.equal(inj.body.length, 0);
});

test('guides: get by id, bad id -> 400, tourist id -> 404', async () => {
  assert.equal((await request(app).get(`/api/guides/${guide1.user.id}`)).status, 200);
  assert.equal((await request(app).get('/api/guides/not-an-id')).status, 400);
  assert.equal((await request(app).get(`/api/guides/${tourist1.user.id}`)).status, 404);
});

test('guides: only guides can update own profile; tourist -> 403', async () => {
  const t = await request(app).put('/api/guides/profile').set(auth(tourist1.token)).send({ bio: 'x' });
  assert.equal(t.status, 403);
  const g = await request(app).put('/api/guides/profile').set(auth(guide1.token))
    .send({ bio: 'Updated', pricePerDay: 1500, role: 'admin', email: 'hack@t.com' });
  assert.equal(g.status, 200);
  assert.equal(g.body.bio, 'Updated');
  assert.equal(g.body.pricePerDay, 1500);
  assert.equal(g.body.role, 'guide');            // mass-assignment blocked
  assert.equal(g.body.email, 'guide1@t.com');
});

let booking;
test('bookings: tourist creates; guide/anonymous cannot; validation', async () => {
  const body = { guideId: guide1.user.id, date: tomorrow, location: 'Sinhagad', message: 'hi' };
  assert.equal((await request(app).post('/api/bookings').send(body)).status, 401);
  assert.equal((await request(app).post('/api/bookings').set(auth(guide2.token)).send(body)).status, 403);
  assert.equal((await request(app).post('/api/bookings').set(auth(tourist1.token)).send({ ...body, date: yesterday })).status, 400);
  assert.equal((await request(app).post('/api/bookings').set(auth(tourist1.token)).send({ ...body, date: 'soon' })).status, 400);
  assert.equal((await request(app).post('/api/bookings').set(auth(tourist1.token)).send({ ...body, guideId: tourist1.user.id })).status, 404);
  assert.equal((await request(app).post('/api/bookings').set(auth(tourist1.token)).send({ ...body, guideId: 'bad' })).status, 400);
  const ok = await request(app).post('/api/bookings').set(auth(tourist1.token)).send(body);
  assert.equal(ok.status, 201);
  assert.equal(ok.body.status, 'pending');
  booking = ok.body;
});

test('bookings: each side sees only their own', async () => {
  const mine = await request(app).get('/api/bookings/my-bookings').set(auth(tourist1.token));
  assert.equal(mine.body.length, 1);
  assert.equal(mine.body[0].guide.name, 'Guide 1');
  assert.equal((await request(app).get('/api/bookings/my-bookings').set(auth(guide1.token))).status, 403);
  assert.equal((await request(app).get('/api/bookings/requests').set(auth(guide1.token))).body.length, 1);
  assert.equal((await request(app).get('/api/bookings/requests').set(auth(guide2.token))).body.length, 0);
});

test('bookings: a different guide cannot change someone else\'s booking (old bug)', async () => {
  const r = await request(app).put(`/api/bookings/${booking._id}/status`).set(auth(guide2.token)).send({ status: 'accepted' });
  assert.equal(r.status, 404);
  const t = await request(app).put(`/api/bookings/${booking._id}/status`).set(auth(tourist1.token)).send({ status: 'accepted' });
  assert.equal(t.status, 403);
});

test('bookings: status value validated; one-way pending -> accepted/rejected', async () => {
  const url = `/api/bookings/${booking._id}/status`;
  assert.equal((await request(app).put(url).set(auth(guide1.token)).send({ status: 'banana' })).status, 400);
  assert.equal((await request(app).put(url).set(auth(guide1.token)).send({ status: 'pending' })).status, 400);
  const ok = await request(app).put(url).set(auth(guide1.token)).send({ status: 'accepted' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.status, 'accepted');
  assert.equal((await request(app).put(url).set(auth(guide1.token)).send({ status: 'rejected' })).status, 409);
});

test('RBAC: authorize() with an admin user; deactivated accounts lose access immediately', async () => {
  admin = await User.create({ name: 'Admin', email: 'admin@t.com', password: 'Passw0rdX', role: 'admin' });
  const login = await request(app).post('/api/auth/login').send({ email: 'admin@t.com', password: 'Passw0rdX' });
  assert.equal(login.body.user.role, 'admin');
  // admin cannot book (tourist-only)
  const r = await request(app).post('/api/bookings').set(auth(login.body.token))
    .send({ guideId: guide1.user.id, date: tomorrow, location: 'X' });
  assert.equal(r.status, 403);

  await User.findByIdAndUpdate(tourist1.user.id, { isActive: false });
  assert.equal((await request(app).get('/api/auth/me').set(auth(tourist1.token))).status, 401);
  const l = await request(app).post('/api/auth/login').send({ email: 'tourist1@t.com', password: 'Passw0rdX' });
  assert.equal(l.status, 403);
});

test('deactivated guides are hidden from listings', async () => {
  await User.findByIdAndUpdate(guide2.user.id, { isActive: false });
  const r = await request(app).get('/api/guides');
  assert.equal(r.body.length, 1);
  assert.equal((await request(app).get(`/api/guides/${guide2.user.id}`)).status, 404);
});

test('errors: unknown route -> JSON 404; malformed JSON -> 400; no stack leaks', async () => {
  const nf = await request(app).get('/api/nope');
  assert.equal(nf.status, 404);
  assert.ok(nf.body.message);
  const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
  assert.equal(bad.status, 400);
  assert.equal(bad.body.stack, undefined);
});
