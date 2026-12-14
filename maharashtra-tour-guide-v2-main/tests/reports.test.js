process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
delete process.env.ANTHROPIC_API_KEY;
const MONGO = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/mtg_test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Itinerary = require('../models/Itinerary');
const Review = require('../models/Review');
const Report = require('../models/Report');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const oid = () => new mongoose.Types.ObjectId();
const reg = async (b) => (await request(app).post('/api/auth/register').send({ password: 'Passw0rdX', ...b })).body;
const plan = { days: [{ stops: [{ type: 'place', name: 'Fort' }] }] };

let admin, t1, t2, g1, g2, g3, I1, I2draft, I3, R1;
const report = (token, body) => request(app).post('/api/reports').set(auth(token)).send(body);
const queue = (q = {}) => request(app).get('/api/admin/reports').query(q).set(auth(admin.token));

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  await Promise.all([User, Itinerary, Review, Report].map((m) => m.syncIndexes()));
  await User.create({ name: 'Admin', email: 'admin@t.com', password: 'Passw0rdX', role: 'admin' });
  admin = (await request(app).post('/api/auth/login').send({ email: 'admin@t.com', password: 'Passw0rdX' })).body;
  t1 = await reg({ name: 'Tina', email: 't1@t.com' });
  t2 = await reg({ name: 'Tom', email: 't2@t.com' });
  g1 = await reg({ name: 'Guide One', email: 'g1@t.com', role: 'guide', location: 'Pune', speciality: 'Forts' });
  g2 = await reg({ name: 'Guide Two', email: 'g2@t.com', role: 'guide', location: 'Mumbai', speciality: 'Food' });
  g3 = await reg({ name: 'Guide Three', email: 'g3@t.com', role: 'guide', location: 'Nashik', speciality: 'Temples' });
  const mk = async (guide, body) => (await request(app).post('/api/itineraries').set(auth(guide.token)).send({ ...plan, ...body })).body;
  I1 = await mk(g1, { title: 'Fort weekend', status: 'published' });
  I2draft = await mk(g1, { title: 'Secret draft' });
  I3 = await mk(g3, { title: 'Nashik temples', status: 'published' });
  R1 = await Review.create({ guide: g1.user.id, tourist: t1.user.id, booking: oid(), rating: 2, comment: 'Terrible guide, buy my crypto' });
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('who can report: logged-in tourists and guides only; admins cannot', async () => {
  const body = { targetType: 'itinerary', targetId: I3._id, reason: 'spam' };
  assert.equal((await request(app).post('/api/reports').send(body)).status, 401);
  assert.equal((await report(admin.token, body)).status, 403);
  assert.equal(await Report.countDocuments(), 0);
});

test('validation: type, id, reason, details', async () => {
  const ok = { targetType: 'itinerary', targetId: I3._id, reason: 'spam' };
  for (const [bad, label] of [
    [{ targetType: 'booking' }, 'type'], [{ targetId: 'nope' }, 'id'], [{ reason: 'rude' }, 'reason'],
    [{ reason: 'other' }, 'other w/o details'], [{ reason: 'other', details: ' ' }, 'other blank'],
    [{ details: 'x'.repeat(501) }, 'details too long'], [{ targetType: undefined }, 'no type'], [{ reason: undefined }, 'no reason'],
  ]) {
    assert.equal((await report(t1.token, { ...ok, ...bad })).status, 400, label);
  }
  assert.equal(await Report.countDocuments(), 0);
});

test('target rules: must exist and be visible to the reporter; own content cannot be reported', async () => {
  const r = (type, id) => report(t2.token, { targetType: type, targetId: id, reason: 'spam' });
  assert.equal((await r('itinerary', oid())).status, 404);
  assert.equal((await r('itinerary', I2draft._id)).status, 404);                 // drafts are not visible -> no probing
  assert.equal((await r('review', oid())).status, 404);
  assert.equal((await r('guide', oid())).status, 404);
  assert.equal((await r('guide', t1.user.id)).status, 404);                      // a tourist is not a guide
  await Itinerary.updateOne({ _id: I3._id }, { hiddenByAdmin: true });
  assert.equal((await r('itinerary', I3._id)).status, 404);                      // hidden by admin
  await Itinerary.updateOne({ _id: I3._id }, { hiddenByAdmin: false });
  await User.updateOne({ _id: g3.user.id }, { isActive: false });
  assert.equal((await r('itinerary', I3._id)).status, 404);                      // owner deactivated
  assert.equal((await r('guide', g3.user.id)).status, 404);
  await User.updateOne({ _id: g3.user.id }, { isActive: true });

  const own = (token, type, id) => report(token, { targetType: type, targetId: id, reason: 'spam' });
  assert.equal((await own(g1.token, 'itinerary', I1._id)).status, 400);          // guide reports own plan
  assert.equal((await own(g1.token, 'guide', g1.user.id)).status, 400);          // guide reports self
  assert.equal((await own(t1.token, 'review', R1._id)).status, 400);             // author reports own review
  assert.equal(await Report.countDocuments(), 0);
});

test('successful reports: stored with a snapshot; once per user per item; many users allowed', async () => {
  const a = await report(t1.token, { targetType: 'itinerary', targetId: I1._id, reason: 'not_tourism', details: '  sells phones  ' });
  assert.equal(a.status, 201);
  assert.equal(a.body.status, 'open');
  assert.equal(a.body.reporter, undefined);
  const stored = await Report.findById(a.body.id);
  assert.equal(stored.source, 'user');
  assert.equal(String(stored.reporter), t1.user.id);
  assert.equal(stored.targetLabel, 'Fort weekend');
  assert.equal(String(stored.targetOwner), g1.user.id);
  assert.equal(stored.details, 'sells phones');

  // same user, same item -> 409 (even with another reason)
  assert.equal((await report(t1.token, { targetType: 'itinerary', targetId: I1._id, reason: 'not_tourism' })).status, 409);
  assert.equal((await report(t1.token, { targetType: 'itinerary', targetId: I1._id, reason: 'spam' })).status, 409);
  // other users can report the same item (a guide too), and the same user can report other items
  assert.equal((await report(t2.token, { targetType: 'itinerary', targetId: I1._id, reason: 'spam' })).status, 201);
  assert.equal((await report(g2.token, { targetType: 'itinerary', targetId: I1._id, reason: 'misleading' })).status, 201);
  assert.equal((await report(t1.token, { targetType: 'guide', targetId: g2.user.id, reason: 'inappropriate' })).status, 201);
  // a guide can report a review about them
  assert.equal((await report(g1.token, { targetType: 'review', targetId: R1._id, reason: 'spam', details: 'crypto ad' })).status, 201);
  assert.equal(await Report.countDocuments(), 5);
});

test('rate limit: 20 reports per rolling 24h per user', async () => {
  const flood = await reg({ name: 'Flood', email: 'flood@t.com' });
  const rows = (ageMs) => Array.from({ length: 20 }, () => ({
    source: 'user', reporter: new mongoose.Types.ObjectId(flood.user.id), targetType: 'review', targetId: oid(), reason: 'spam',
    status: 'open', createdAt: new Date(Date.now() - ageMs), updatedAt: new Date(),
  }));
  await Report.collection.insertMany(rows(60 * 1000));
  const blocked = await report(flood.token, { targetType: 'itinerary', targetId: I3._id, reason: 'spam' });
  assert.equal(blocked.status, 429);

  const old = await reg({ name: 'Old', email: 'old@t.com' });
  await Report.collection.insertMany(rows(2 * 24 * 3600 * 1000).map((r) => ({ ...r, reporter: new mongoose.Types.ObjectId(old.user.id) })));
  assert.equal((await report(old.token, { targetType: 'itinerary', targetId: I3._id, reason: 'spam' })).status, 201);
  await Report.deleteMany({ reporter: { $in: [flood.user.id, old.user.id] } });
});

test('admin queue: RBAC, filters, reporter info, "how many reported this", pagination, validation', async () => {
  assert.equal((await request(app).get('/api/admin/reports')).status, 401);
  assert.equal((await request(app).get('/api/admin/reports').set(auth(t1.token))).status, 403);
  assert.equal((await request(app).get('/api/admin/reports').set(auth(g1.token))).status, 403);

  const all = await queue();
  assert.equal(all.status, 200);
  assert.equal(all.body.length, 5);
  assert.equal(all.headers['x-total-count'], '5');
  assert.ok(all.body.every((r) => r.status === 'open'));

  const onI1 = (await queue({ targetType: 'itinerary' })).body;
  assert.equal(onI1.length, 3);
  assert.ok(onI1.every((r) => r.openReportsOnTarget === 3));                     // 3 people reported the same plan
  assert.ok(onI1[0].reporter.email && onI1[0].reporter.name);
  assert.equal((await queue({ targetType: 'guide' })).body[0].openReportsOnTarget, 1);
  assert.equal((await queue({ reason: 'spam' })).body.length, 2);
  assert.equal((await queue({ source: 'ai' })).body.length, 0);
  assert.equal((await queue({ source: 'user' })).body.length, 5);
  assert.equal((await queue({ status: 'resolved' })).body.length, 0);
  assert.equal((await queue({ limit: 2, page: 3 })).body.length, 1);
  for (const q of [{ status: 'x' }, { source: 'bot' }, { targetType: 'booking' }, { reason: 'rude' }, { limit: 1000 }, { page: 0 }]) {
    assert.equal((await queue(q)).status, 400, JSON.stringify(q));
  }
});

const act = (token, id, body) => request(app).patch(`/api/admin/reports/${id}`).set(auth(token)).send(body);
test('resolve / dismiss: admin only, validated, only open reports, optional "apply to all on this item"', async () => {
  const [first, ...others] = (await queue({ targetType: 'itinerary' })).body;
  assert.equal((await request(app).patch(`/api/admin/reports/${first._id}`).send({ status: 'resolved' })).status, 401);
  assert.equal((await act(t1.token, first._id, { status: 'resolved' })).status, 403);
  assert.equal((await act(admin.token, first._id, { status: 'open' })).status, 400);
  assert.equal((await act(admin.token, first._id, {})).status, 400);
  assert.equal((await act(admin.token, first._id, { status: 'resolved', note: 'x'.repeat(501) })).status, 400);
  assert.equal((await act(admin.token, first._id, { status: 'resolved', applyToAll: 'yes' })).status, 400);
  assert.equal((await act(admin.token, 'bad', { status: 'resolved' })).status, 400);
  assert.equal((await act(admin.token, oid(), { status: 'resolved' })).status, 404);

  const r = await act(admin.token, first._id, { status: 'dismissed', note: 'Looks fine to me' });
  assert.equal(r.status, 200);
  assert.equal(r.body.affected, 1);
  assert.equal(r.body.report.status, 'dismissed');
  assert.equal(r.body.report.adminNote, 'Looks fine to me');
  assert.equal(String(r.body.report.resolvedBy), admin.user.id);
  assert.ok(r.body.report.resolvedAt);
  assert.equal((await act(admin.token, first._id, { status: 'resolved' })).status, 409);       // already handled
  assert.equal(await Report.countDocuments({ status: 'open' }), 4);

  // the other two reports on the same plan, in one go
  const all = await act(admin.token, others[0]._id, { status: 'dismissed', applyToAll: true });
  assert.equal(all.body.affected, 2);
  assert.equal(await Report.countDocuments({ status: 'open' }), 2);
  assert.equal((await queue({ status: 'dismissed' })).body.length, 3);
});

test('hiding an itinerary / deleting a review / deactivating a guide closes their open reports', async () => {
  // fresh reports on I1
  await Report.deleteMany({});
  await report(t1.token, { targetType: 'itinerary', targetId: I1._id, reason: 'spam' });
  await report(t2.token, { targetType: 'itinerary', targetId: I1._id, reason: 'spam' });
  assert.equal(await Report.countDocuments({ status: 'open' }), 2);
  const hide = await request(app).patch(`/api/admin/itineraries/${I1._id}/moderation`).set(auth(admin.token)).send({ hidden: true, reason: 'Not tourism' });
  assert.equal(hide.status, 200);
  const closed = await Report.find({ targetId: I1._id });
  assert.ok(closed.every((r) => r.status === 'resolved' && String(r.resolvedBy) === admin.user.id && /Hidden by admin: Not tourism/.test(r.adminNote)));
  await request(app).patch(`/api/admin/itineraries/${I1._id}/moderation`).set(auth(admin.token)).send({ hidden: false });

  // review deleted by the admin
  await report(g1.token, { targetType: 'review', targetId: R1._id, reason: 'spam' });
  assert.equal((await request(app).delete(`/api/reviews/${R1._id}`).set(auth(admin.token))).status, 200);
  const rr = await Report.findOne({ targetType: 'review', targetId: R1._id });
  assert.equal(rr.status, 'resolved');
  assert.equal(rr.adminNote, 'Review deleted');
  assert.equal(rr.targetLabel.startsWith('Review (2/5)'), true);                   // snapshot survives deletion

  // itinerary deleted by its own guide
  await report(t1.token, { targetType: 'itinerary', targetId: I3._id, reason: 'misleading' });
  assert.equal((await request(app).delete(`/api/itineraries/${I3._id}`).set(auth(g3.token))).status, 200);
  const ir = await Report.findOne({ targetId: I3._id });
  assert.equal(ir.status, 'resolved');
  assert.equal(ir.resolvedBy, null);
  assert.equal(ir.targetLabel, 'Nashik temples');

  // guide deactivated
  await report(t1.token, { targetType: 'guide', targetId: g2.user.id, reason: 'inappropriate' });
  const d = await request(app).patch(`/api/admin/users/${g2.user.id}/status`).set(auth(admin.token)).send({ isActive: false });
  assert.equal(d.status, 200);
  assert.equal((await Report.findOne({ targetType: 'guide', targetId: g2.user.id })).status, 'resolved');
  assert.equal(await Report.countDocuments({ status: 'open' }), 0);
});

test('stats include open report counts', async () => {
  await report(t1.token, { targetType: 'guide', targetId: g1.user.id, reason: 'misleading' });
  await Report.create({ source: 'ai', targetType: 'itinerary', targetId: oid(), reason: 'spam', aiConfidence: 0.9 });
  const s = await request(app).get('/api/admin/stats').set(auth(admin.token));
  assert.deepEqual(s.body.reports, { open: 2, openFromUsers: 1, openFromAi: 1 });
});

test('AI flagging does nothing and is reported as unavailable while no API key exists', async () => {
  const ai = require('../services/ai');
  assert.equal(ai.isConfigured(), false);
  assert.equal(ai.scheduleScan('itinerary', I1._id), null);                        // not even a DB call
  const st = await request(app).get('/api/admin/moderation/ai').set(auth(admin.token));
  assert.equal(st.status, 200);
  assert.deepEqual([st.body.configured, st.body.enabled, st.body.active], [false, false, false]);
  const on = await request(app).put('/api/admin/moderation/ai').set(auth(admin.token)).send({ enabled: true });
  assert.equal(on.status, 409);
  assert.match(on.body.message, /no API key/);
});
