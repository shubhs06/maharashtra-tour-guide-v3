process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.CLOUDINARY_CLOUD_NAME = 'testcloud';
process.env.CLOUDINARY_API_KEY = '123456789';
process.env.CLOUDINARY_API_SECRET = 'abcd';
const MONGO = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/mtg_test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Itinerary = require('../models/Itinerary');
const Destination = require('../models/Destination');
const cloud = require('../utils/cloudinary');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const reg = async (b) => (await request(app).post('/api/auth/register').send({ password: 'Passw0rdX', ...b })).body;
const guideBody = (n, loc = 'Pune') => ({ name: `Guide ${n}`, email: `g${n}@t.com`, role: 'guide', location: loc, speciality: 'Forts' });

let admin, tourist, g1, g2, d1, d2;
const img = (guide, name = 'a.jpg') => `https://res.cloudinary.com/testcloud/image/upload/v1700000000/maharashtra-tour-guide/itineraries/${guide.user.id}/${name}`;
const vid = (guide, name = 'v.mp4') => `https://res.cloudinary.com/testcloud/video/upload/v1700000000/maharashtra-tour-guide/itineraries/${guide.user.id}/${name}`;

const post = (token, body) => request(app).post('/api/itineraries').set(auth(token)).send(body);
const stop = (over = {}) => ({ type: 'place', name: 'Somewhere', ...over });
const day = (stops = [stop()], over = {}) => ({ title: 'Day', stops, ...over });

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  await Promise.all([User, Itinerary, Destination].map((m) => m.syncIndexes()));
  await User.create({ name: 'Admin', email: 'admin@t.com', password: 'Passw0rdX', role: 'admin' });
  admin = (await request(app).post('/api/auth/login').send({ email: 'admin@t.com', password: 'Passw0rdX' })).body;
  tourist = await reg({ name: 'Tina', email: 't@t.com' });
  g1 = await reg(guideBody(1));
  g2 = await reg(guideBody(2, 'Mumbai'));
  const mk = (name) => Destination.create({ name, shortDescription: 's', description: 'd', category: 'fort', region: 'Konkan', district: 'X' });
  d1 = await mk('Raigad Fort');
  d2 = await mk('Sinhagad Fort');
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

// ---------------------------------------------------------------- uploads
test('cloudinary signature matches the example published in Cloudinary docs', () => {
  const sig = cloud.sign({ eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: 1315060510 }, 'abcd');
  assert.equal(sig, 'bfd09f95f331f558cbd1320e67aa8d488770583e');
});

test('POST /uploads/sign: guides only, validated, returns a correct signature scoped to the guide folder', async () => {
  const sign = (token, body) => request(app).post('/api/uploads/sign').set(auth(token)).send(body);
  assert.equal((await request(app).post('/api/uploads/sign').send({ resourceType: 'image' })).status, 401);
  assert.equal((await sign(tourist.token, { resourceType: 'image' })).status, 403);
  assert.equal((await sign(admin.token, { resourceType: 'image' })).status, 403);
  assert.equal((await sign(g1.token, {})).status, 400);
  assert.equal((await sign(g1.token, { resourceType: 'raw' })).status, 400);

  const r = await sign(g1.token, { resourceType: 'video' });
  assert.equal(r.status, 200);
  assert.equal(r.body.cloudName, 'testcloud');
  assert.equal(r.body.apiKey, '123456789');
  assert.equal(r.body.folder, `maharashtra-tour-guide/itineraries/${g1.user.id}`);
  assert.equal(r.body.uploadUrl, 'https://api.cloudinary.com/v1_1/testcloud/video/upload');
  assert.equal(r.body.maxFileSizeMB, 100);
  assert.ok(Math.abs(r.body.timestamp - Date.now() / 1000) < 10);
  const expected = crypto.createHash('sha1').update(`folder=${r.body.folder}&timestamp=${r.body.timestamp}abcd`).digest('hex');
  assert.equal(r.body.signature, expected);
  assert.equal(JSON.stringify(r.body).includes('abcd'), false);          // secret never leaves the server
  assert.equal((await sign(g1.token, { resourceType: 'image' })).body.maxFileSizeMB, 10);
  // different guides get different folders
  assert.notEqual((await sign(g2.token, { resourceType: 'image' })).body.folder, r.body.folder);
});

test('POST /uploads/sign: 503 when Cloudinary is not configured', async () => {
  const saved = process.env.CLOUDINARY_API_SECRET;
  delete process.env.CLOUDINARY_API_SECRET;
  const r = await request(app).post('/api/uploads/sign').set(auth(g1.token)).send({ resourceType: 'image' });
  process.env.CLOUDINARY_API_SECRET = saved;
  assert.equal(r.status, 503);
});

// ---------------------------------------------------------------- create
let full, itin;
test('create: only guides; full plan with places, hotel, food, photos and video', async () => {
  const body = {
    title: 'Two days in the Sahyadris', summary: 'Forts, views and food.', description: 'A relaxed weekend.',
    bestSeason: ['monsoon', 'winter', 'monsoon'], pricePerPerson: 4500,
    media: [{ type: 'image', url: img(g1, 'cover.jpg'), caption: 'Sunrise at Raigad' }, { type: 'video', url: vid(g1) }],
    days: [
      { title: 'Raigad', notes: 'Start early', stops: [
        { type: 'place', name: 'Raigad Fort', time: '07:00', destination: String(d1._id), description: 'Ropeway or steps', media: [{ type: 'image', url: img(g1, 'fort.jpg') }] },
        { type: 'food', name: 'Misal at Mahad', time: '12:30', priceEstimate: 150, media: [{ type: 'image', url: img(g1, 'misal.jpg'), caption: 'Spicy!' }] },
        { type: 'hotel', name: 'Hill View Resort', address: 'Pachad', priceEstimate: 2500, media: [{ type: 'video', url: vid(g1, 'room.mp4') }] },
      ] },
      { title: 'Sinhagad', stops: [{ type: 'place', name: 'Sinhagad Fort', destination: String(d2._id) }, { type: 'transport', name: 'Cab back to Pune' }] },
    ],
  };
  assert.equal((await request(app).post('/api/itineraries').send(body)).status, 401);
  assert.equal((await post(tourist.token, body)).status, 403);
  assert.equal((await post(admin.token, body)).status, 403);

  const r = await post(g1.token, { ...body, guide: g2.user.id, durationDays: 99, _id: new mongoose.Types.ObjectId(), createdAt: '2000-01-01', evil: 'x' });
  assert.equal(r.status, 201);
  assert.equal(r.body.status, 'draft');                                 // drafts by default
  assert.equal(String(r.body.guide), g1.user.id);                       // mass assignment ignored
  assert.equal(r.body.durationDays, 2);                                 // derived, not trusted
  assert.deepEqual(r.body.bestSeason, ['monsoon', 'winter']);           // de-duplicated
  assert.equal(r.body.days[0].stops.length, 3);
  assert.equal(r.body.days[0].stops[2].media[0].type, 'video');
  assert.equal(r.body.evil, undefined);
  assert.ok(new Date(r.body.createdAt).getFullYear() > 2000);
  full = body;
  itin = r.body;
});

test('create: minimal itinerary (title only) is a valid draft', async () => {
  const r = await post(g2.token, { title: 'Mumbai food crawl' });
  assert.equal(r.status, 201);
  assert.equal(r.body.durationDays, 0);
  assert.deepEqual(r.body.days, []);
});

test('create: validation of fields', async () => {
  const bad = async (body, field) => {
    const r = await post(g1.token, { title: 'Valid title', ...body });
    assert.equal(r.status, 400, `${field}: ${JSON.stringify(body).slice(0, 80)}`);
    if (field) assert.ok(r.body.errors.some((e) => e.field.startsWith(field)), `${field} not in ${JSON.stringify(r.body.errors)}`);
  };
  assert.equal((await post(g1.token, {})).status, 400);
  await bad({ title: 'ab' }, 'title');
  await bad({ title: 123 }, 'title');
  await bad({ summary: 'x'.repeat(301) }, 'summary');
  await bad({ status: 'archived' }, 'status');
  await bad({ bestSeason: ['spring'] }, 'bestSeason');
  await bad({ pricePerPerson: -1 }, 'pricePerPerson');
  await bad({ pricePerPerson: '100' }, 'pricePerPerson');
  await bad({ days: 'many' }, 'days');
  await bad({ days: ['x'] }, 'days[0]');
  await bad({ days: [day([stop({ type: 'spaceship' })])] }, 'days[0].stops[0].type');
  await bad({ days: [day([stop({ name: '' })])] }, 'days[0].stops[0].name');
  await bad({ days: [day([{ type: 'food' }])] }, 'days[0].stops[0].name');
  await bad({ days: [day([stop({ priceEstimate: -5 })])] }, 'days[0].stops[0].priceEstimate');
  await bad({ days: [day([stop({ description: 'x'.repeat(1001) })])] }, 'days[0].stops[0].description');
  await bad({ days: Array.from({ length: 31 }, () => day()) }, 'days');
  await bad({ days: [day(Array.from({ length: 16 }, () => stop()))] }, 'days[0].stops');
  await bad({ days: [day([stop({ type: 'hotel', destination: String(d1._id) })])] }, 'days[0].stops[0].destination');
  await bad({ days: [day([stop({ destination: 'nope' })])] }, 'days[0].stops[0].destination');
  await bad({ days: [day([stop({ destination: String(new mongoose.Types.ObjectId()) })])] }, 'days');   // does not exist
  assert.equal(await Itinerary.countDocuments({ guide: g1.user.id }), 1);   // only the first valid one exists
});

test('create: media rules (ours only, own folder, matching type, size of lists)', async () => {
  const bad = async (media, label) => {
    const r = await post(g1.token, { title: 'Media test', media });
    assert.equal(r.status, 400, label);
  };
  await bad([{ type: 'image', url: 'https://evil.com/a.jpg' }], 'foreign host');
  await bad([{ type: 'image', url: 'https://res.cloudinary.com/othercloud/image/upload/v1/maharashtra-tour-guide/itineraries/' + g1.user.id + '/a.jpg' }], 'other cloud');
  await bad([{ type: 'image', url: img(g2) }], "another guide's folder");
  await bad([{ type: 'image', url: `https://res.cloudinary.com/testcloud/image/upload/v1/sample.jpg` }], 'not in our folder');
  await bad([{ type: 'image', url: vid(g1) }], 'video url declared as image');
  await bad([{ type: 'video', url: img(g1) }], 'image url declared as video');
  await bad([{ type: 'gif', url: img(g1) }], 'bad type');
  await bad([{ type: 'image' }], 'no url');
  await bad([{ type: 'image', url: img(g1) + '?x=1' }], 'query string');
  await bad([{ type: 'image', url: 'javascript:alert(1)' }], 'js url');
  await bad('photo.jpg', 'not a list');
  await bad(Array.from({ length: 21 }, (_, i) => ({ type: 'image', url: img(g1, `${i}.jpg`) })), '21 items');
  const stopMedia = Array.from({ length: 6 }, (_, i) => ({ type: 'image', url: img(g1, `${i}.jpg`) }));
  assert.equal((await post(g1.token, { title: 'Stop media', days: [day([stop({ media: stopMedia })])] })).status, 400);
  // exactly 20 / 5 is fine
  const ok = await post(g1.token, { title: 'At the limit', media: Array.from({ length: 20 }, (_, i) => ({ type: 'image', url: img(g1, `${i}.jpg`) })), days: [day([stop({ media: stopMedia.slice(0, 5) })])] });
  assert.equal(ok.status, 201);
  await Itinerary.deleteOne({ _id: ok.body._id });
});

test('create: media is rejected if uploads are not configured', async () => {
  const saved = process.env.CLOUDINARY_CLOUD_NAME;
  delete process.env.CLOUDINARY_CLOUD_NAME;
  const r = await post(g1.token, { title: 'No cloud', media: [{ type: 'image', url: img(g1) }] });
  const noMedia = await post(g1.token, { title: 'No cloud, no media' });
  process.env.CLOUDINARY_CLOUD_NAME = saved;
  assert.equal(r.status, 400);
  assert.match(r.body.message, /not configured/);
  assert.equal(noMedia.status, 201);
  await Itinerary.deleteOne({ _id: noMedia.body._id });
});

test('publish needs at least one stop', async () => {
  assert.equal((await post(g1.token, { title: 'Empty plan', status: 'published' })).status, 400);
  assert.equal((await post(g1.token, { title: 'Empty day', status: 'published', days: [day([])] })).status, 400);
  const ok = await post(g1.token, { title: 'One stop', status: 'published', days: [day()] });
  assert.equal(ok.status, 201);
  await Itinerary.deleteOne({ _id: ok.body._id });
});

// ---------------------------------------------------------------- visibility
test('drafts are invisible to the public, other guides, tourists; owner and admin can see them', async () => {
  const url = `/api/itineraries/${itin._id}`;
  assert.equal((await request(app).get(url)).status, 404);
  assert.equal((await request(app).get(url).set(auth(g2.token))).status, 404);
  assert.equal((await request(app).get(url).set(auth(tourist.token))).status, 404);
  assert.equal((await request(app).get(url).set(auth('garbage-token'))).status, 404);   // bad token = anonymous, not 401
  assert.equal((await request(app).get(url).set(auth(g1.token))).status, 200);
  assert.equal((await request(app).get(url).set(auth(admin.token))).status, 200);
  assert.equal((await request(app).get('/api/itineraries')).body.length, 0);
});

test('mine: guide-only, own itineraries incl. drafts, lightweight projection', async () => {
  assert.equal((await request(app).get('/api/itineraries/mine')).status, 401);
  assert.equal((await request(app).get('/api/itineraries/mine').set(auth(tourist.token))).status, 403);
  const r = await request(app).get('/api/itineraries/mine').set(auth(g1.token));
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 1);
  assert.equal(r.body[0].days, undefined);
  assert.equal(r.body[0].media.length, 1);                   // only the cover
  assert.equal((await request(app).get('/api/itineraries/mine').set(auth(g2.token))).body.length, 1);
});

test('publish via PUT, then it is public; detail has populated destinations and safe guide info', async () => {
  const pub = await request(app).put(`/api/itineraries/${itin._id}`).set(auth(g1.token)).send({ status: 'published' });
  assert.equal(pub.status, 200);
  assert.equal(pub.body.status, 'published');

  const d = await request(app).get(`/api/itineraries/${itin._id}`);
  assert.equal(d.status, 200);
  assert.equal(d.body.title, 'Two days in the Sahyadris');
  assert.equal(d.body.days[0].stops[0].destination.name, 'Raigad Fort');
  assert.equal(d.body.days[0].stops[0].destination.slug, 'raigad-fort');
  assert.equal(d.body.days[0].stops[1].media[0].caption, 'Spicy!');
  assert.equal(d.body.media.length, 2);
  assert.equal(d.body.guide.name, 'Guide 1');
  assert.equal(d.body.guide.email, undefined);
  assert.equal(d.body.guide.password, undefined);
  assert.equal(d.body.guide.isActive, true);
  assert.equal((await request(app).get('/api/itineraries/bad')).status, 400);
  assert.equal((await request(app).get(`/api/itineraries/${new mongoose.Types.ObjectId()}`)).status, 404);
});

test('public list: lightweight items, only published, filters, sort, pagination', async () => {
  // more published plans to filter on
  const mk = (guide, title, days, extra = {}) => post(guide.token, { title, status: 'published', days, ...extra });
  await mk(g1, 'Weekend at Sinhagad', [day([stop({ destination: String(d2._id) })]), day()], { summary: 'Quick trek' });
  await mk(g1, 'Long Konkan road trip', Array.from({ length: 5 }, () => day()));
  await mk(g2, 'Mumbai heritage walk', [day([stop({ name: 'Gateway' })])], { summary: 'Colaba and Fort' });
  await post(g2.token, { title: 'Draft only', days: [day()] });                      // stays draft

  const get = (q) => request(app).get('/api/itineraries').query(q);
  const all = await get({});
  assert.equal(all.status, 200);
  assert.equal(all.body.length, 4);
  assert.equal(all.headers['x-total-count'], '4');
  assert.ok(all.body.every((i) => i.status === 'published' && i.days === undefined && i.media.length <= 1));
  assert.equal(all.body[0].guide.email, undefined);
  const first = all.body.find((i) => i.title === 'Two days in the Sahyadris');
  assert.equal(first.media[0].caption, 'Sunrise at Raigad');

  assert.equal((await get({ guide: g2.user.id })).body.length, 1);
  assert.equal((await get({ guide: g1.user.id })).body.length, 3);
  assert.deepEqual((await get({ destination: String(d2._id) })).body.map((i) => i.title).sort(), ['Two days in the Sahyadris', 'Weekend at Sinhagad']);
  assert.equal((await get({ destination: String(d1._id) })).body.length, 1);
  assert.equal((await get({ maxDays: 2 })).body.length, 3);
  assert.equal((await get({ search: 'COLABA' })).body.length, 1);                    // summary, case-insensitive
  assert.equal((await get({ search: 'konkan' })).body.length, 1);                    // title
  assert.equal((await get({ search: '.*' })).body.length, 0);
  assert.equal((await get({ sort: 'longest' })).body[0].title, 'Long Konkan road trip');
  assert.equal((await get({ sort: 'shortest' })).body[0].durationDays, 1);
  const p = await get({ limit: 3, page: 2 });
  assert.equal(p.body.length, 1);
  assert.equal(p.headers['x-total-count'], '4');
  for (const q of [{ guide: 'bad' }, { destination: 'bad' }, { maxDays: 0 }, { maxDays: 99 }, { sort: 'random' }, { limit: 500 }]) {
    assert.equal((await get(q)).status, 400, JSON.stringify(q));
  }
});

// ---------------------------------------------------------------- update / delete
test('update: owner only; partial; days replaced wholesale; duration recalculated; slug-like fields untouched', async () => {
  const put = (token, id, body) => request(app).put(`/api/itineraries/${id}`).set(auth(token)).send(body);
  assert.equal((await request(app).put(`/api/itineraries/${itin._id}`).send({ title: 'x y z' })).status, 401);
  assert.equal((await put(tourist.token, itin._id, { title: 'Hacked' })).status, 403);
  assert.equal((await put(g2.token, itin._id, { title: 'Hacked' })).status, 403);
  assert.equal((await put(admin.token, itin._id, { title: 'Hacked' })).status, 403);   // admins moderate by deleting, not editing
  assert.equal((await put(g1.token, 'bad', {})).status, 400);
  assert.equal((await put(g1.token, new mongoose.Types.ObjectId(), { title: 'Nope' })).status, 404);

  const r1 = await put(g1.token, itin._id, { title: 'Renamed trip', pricePerPerson: null, guide: g2.user.id });
  assert.equal(r1.status, 200);
  assert.equal(r1.body.title, 'Renamed trip');
  assert.equal(r1.body.pricePerPerson, null);
  assert.equal(r1.body.days.length, 2);                        // untouched
  assert.equal(r1.body.media.length, 2);
  assert.equal(String(r1.body.guide), g1.user.id);

  const r2 = await put(g1.token, itin._id, { days: [day([stop({ name: 'Only stop' })])] });
  assert.equal(r2.body.days.length, 1);
  assert.equal(r2.body.durationDays, 1);
  assert.equal(r2.body.days[0].stops[0].name, 'Only stop');

  assert.equal((await put(g1.token, itin._id, { title: 'ab' })).status, 400);
  assert.equal((await put(g1.token, itin._id, { media: [{ type: 'image', url: img(g2) }] })).status, 400);   // can't borrow others' files
  const r3 = await put(g1.token, itin._id, { media: [] });
  assert.equal(r3.body.media.length, 0);
  assert.equal((await put(g1.token, itin._id, { days: [] })).status, 400);                  // would leave a published plan empty
  const r4 = await put(g1.token, itin._id, { status: 'draft', days: [] });
  assert.equal(r4.status, 200);
  assert.equal(r4.body.durationDays, 0);
  assert.equal((await request(app).get('/api/itineraries').query({ search: 'Renamed' })).body.length, 0);   // unpublished -> gone
});

test('delete: owner or admin; others forbidden; then 404', async () => {
  const del = (token, id) => request(app).delete(`/api/itineraries/${id}`).set(auth(token));
  const victim = (await post(g1.token, { title: 'Delete me' })).body;
  assert.equal((await request(app).delete(`/api/itineraries/${victim._id}`)).status, 401);
  assert.equal((await del(tourist.token, victim._id)).status, 403);
  assert.equal((await del(g2.token, victim._id)).status, 403);
  assert.equal((await del(g1.token, 'bad')).status, 400);
  assert.equal((await del(g1.token, victim._id)).status, 200);
  assert.equal((await del(g1.token, victim._id)).status, 404);

  const other = (await post(g2.token, { title: 'Admin removes me' })).body;
  assert.equal((await del(admin.token, other._id)).status, 200);
  assert.equal(await Itinerary.countDocuments({ _id: other._id }), 0);
});

// ---------------------------------------------------------------- moderation / interaction with other features
test('deactivated guide: itineraries vanish from list and detail (owner/admin still see them); reappear on reactivation', async () => {
  const before = (await request(app).get('/api/itineraries')).body.length;
  assert.ok(before >= 2);
  const pub = (await request(app).get('/api/itineraries').query({ guide: g1.user.id })).body[0];

  await User.findByIdAndUpdate(g1.user.id, { isActive: false });
  const afterList = await request(app).get('/api/itineraries');
  assert.ok(afterList.body.every((i) => i.guide._id !== g1.user.id));
  assert.equal(afterList.headers['x-total-count'], String(afterList.body.length));
  assert.equal((await request(app).get('/api/itineraries').query({ guide: g1.user.id })).body.length, 0);
  assert.equal((await request(app).get(`/api/itineraries/${pub._id}`)).status, 404);
  assert.equal((await request(app).get(`/api/itineraries/${pub._id}`).set(auth(admin.token))).status, 200);

  await User.findByIdAndUpdate(g1.user.id, { isActive: true });
  assert.equal((await request(app).get(`/api/itineraries/${pub._id}`)).status, 200);
});

test('admin: itineraries list with filters, and stats include itineraries', async () => {
  assert.equal((await request(app).get('/api/admin/itineraries')).status, 401);
  assert.equal((await request(app).get('/api/admin/itineraries').set(auth(g1.token))).status, 403);
  const get = (q) => request(app).get('/api/admin/itineraries').query(q).set(auth(admin.token));
  const all = await get({});
  assert.equal(all.status, 200);
  const total = await Itinerary.countDocuments();
  assert.equal(all.body.length, total);
  assert.equal(all.headers['x-total-count'], String(total));
  assert.ok(all.body[0].guide.email);                         // admins see contact info
  assert.equal(all.body[0].days, undefined);
  const drafts = await get({ status: 'draft' });
  assert.ok(drafts.body.length >= 1 && drafts.body.every((i) => i.status === 'draft'));
  assert.equal((await get({ guide: g2.user.id })).body.every((i) => i.guide._id === g2.user.id), true);
  assert.equal((await get({ status: 'nope' })).status, 400);

  const stats = await request(app).get('/api/admin/stats').set(auth(admin.token));
  const published = await Itinerary.countDocuments({ status: 'published' });
  assert.deepEqual(stats.body.itineraries, { total, published, draft: total - published, hidden: 0 });
});
