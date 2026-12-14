process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
const MONGO = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/mtg_test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Destination = require('../models/Destination');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const valid = (over = {}) => ({
  name: 'Sinhagad Fort', shortDescription: 'Hill fort near Pune.', description: 'A hill fort.',
  category: 'fort', region: 'Western Maharashtra', district: 'Pune',
  bestSeason: ['monsoon'], lat: 18.36, lng: 73.75, ...over,
});

let adminToken, touristToken, guideToken, created;

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  await Destination.syncIndexes();
  await User.syncIndexes();
  await User.create({ name: 'Admin', email: 'admin@t.com', password: 'Passw0rdX', role: 'admin' });
  adminToken = (await request(app).post('/api/auth/login').send({ email: 'admin@t.com', password: 'Passw0rdX' })).body.token;
  touristToken = (await request(app).post('/api/auth/register').send({ name: 'Tom', email: 't@t.com', password: 'Passw0rdX' })).body.token;
  guideToken = (await request(app).post('/api/auth/register').send({
    name: 'Gina', email: 'g@t.com', password: 'Passw0rdX', role: 'guide', location: 'Pune', speciality: 'Forts',
  })).body.token;
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('RBAC: only admins can create/update/delete; anonymous 401', async () => {
  assert.equal((await request(app).post('/api/destinations').send(valid())).status, 401);
  assert.equal((await request(app).post('/api/destinations').set(auth(touristToken)).send(valid())).status, 403);
  assert.equal((await request(app).post('/api/destinations').set(auth(guideToken)).send(valid())).status, 403);
  assert.equal((await request(app).put('/api/destinations/' + new mongoose.Types.ObjectId()).set(auth(guideToken)).send({ name: 'x' })).status, 403);
  assert.equal((await request(app).delete('/api/destinations/' + new mongoose.Types.ObjectId()).set(auth(touristToken))).status, 403);
  assert.equal(await Destination.countDocuments(), 0);
});

test('admin creates a destination: slug generated, createdBy set, mass-assignment ignored', async () => {
  const r = await request(app).post('/api/destinations').set(auth(adminToken))
    .send(valid({ slug: 'hacked', createdBy: new mongoose.Types.ObjectId(), _id: new mongoose.Types.ObjectId() }));
  assert.equal(r.status, 201);
  assert.equal(r.body.slug, 'sinhagad-fort');
  assert.ok(r.body.createdBy);
  assert.notEqual(r.body.slug, 'hacked');
  assert.equal(r.body.isActive, true);
  assert.equal(r.body.entryFee, null);
  created = r.body;
});

test('create: validation errors', async () => {
  const post = (b) => request(app).post('/api/destinations').set(auth(adminToken)).send(b);
  const empty = await post({});
  assert.equal(empty.status, 400);
  assert.ok(empty.body.errors.length >= 6);
  assert.equal((await post(valid({ name: 'Other', category: 'spaceport' }))).status, 400);
  assert.equal((await post(valid({ name: 'Other', region: 'Gujarat' }))).status, 400);
  assert.equal((await post(valid({ name: 'Other', lat: 123 }))).status, 400);
  assert.equal((await post(valid({ name: 'Other', entryFee: -5 }))).status, 400);
  assert.equal((await post(valid({ name: 'Other', images: ['javascript:alert(1)'] }))).status, 400);
  assert.equal((await post(valid({ name: 'Other', bestSeason: ['spring'] }))).status, 400);
  assert.equal((await post(valid({ name: 'Other', tips: 'not-a-list' }))).status, 400);
  assert.equal((await post(valid())).status, 409); // duplicate name -> unique index
  assert.equal(await Destination.countDocuments(), 1);
});

test('seed-style data: several destinations to filter on', async () => {
  const mk = (b) => request(app).post('/api/destinations').set(auth(adminToken)).send(b);
  await mk(valid({ name: 'Tarkarli Beach', shortDescription: 'Clear water and scuba.', description: 'A Konkan beach.', category: 'beach', region: 'Konkan', district: 'Sindhudurg', bestSeason: ['winter'], isFeatured: true, entryFee: 0 }));
  await mk(valid({ name: 'Raigad Fort', shortDescription: 'Shivaji capital.', description: 'Hill fort.', region: 'Konkan', district: 'Raigad', bestSeason: ['all-year'] }));
  await mk(valid({ name: 'Ajanta Caves', shortDescription: 'Buddhist murals.', description: 'Rock-cut caves.', category: 'caves', region: 'Marathwada', district: 'Chhatrapati Sambhajinagar', bestSeason: ['winter'], isFeatured: true }));
  assert.equal(await Destination.countDocuments(), 4);
});

test('public list: no auth needed, featured first, X-Total-Count', async () => {
  const r = await request(app).get('/api/destinations');
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 4);
  assert.equal(r.headers['x-total-count'], '4');
  assert.ok(r.body[0].isFeatured && r.body[1].isFeatured);   // Ajanta, Tarkarli first
  assert.equal(r.body[0].name, 'Ajanta Caves');
});

test('filters: category, region, season (all-year matches), featured, search, combined', async () => {
  const get = (q) => request(app).get('/api/destinations').query(q);
  assert.deepEqual((await get({ category: 'fort' })).body.map((d) => d.name).sort(), ['Raigad Fort', 'Sinhagad Fort']);
  assert.equal((await get({ region: 'Konkan' })).body.length, 2);
  // Raigad is all-year so it matches winter too
  assert.deepEqual((await get({ season: 'winter' })).body.map((d) => d.name).sort(), ['Ajanta Caves', 'Raigad Fort', 'Tarkarli Beach']);
  assert.equal((await get({ featured: 'true' })).body.length, 2);
  assert.equal((await get({ featured: 'false' })).body.length, 2);
  assert.equal((await get({ search: 'pune' })).body.length, 1);   // district + description match
  assert.equal((await get({ search: 'sindhudurg' })).body.length, 1);   // district only
  assert.equal((await get({ search: 'murals' })).body.length, 1);       // shortDescription only
  assert.equal((await get({ search: 'RAIGAD' })).body.length, 1); // case-insensitive
  assert.equal((await get({ category: 'fort', region: 'Konkan' })).body.length, 1);
  assert.equal((await get({ search: '.*' })).body.length, 0);     // regex escaped
});

test('list: sort + pagination + bad query values', async () => {
  const get = (q) => request(app).get('/api/destinations').query(q);
  assert.equal((await get({ sort: 'name' })).body[0].name, 'Ajanta Caves');
  assert.equal((await get({ sort: '-name' })).body[0].name, 'Tarkarli Beach');
  const p = await get({ sort: 'name', limit: 2, page: 2 });
  assert.deepEqual(p.body.map((d) => d.name), ['Sinhagad Fort', 'Tarkarli Beach']);
  assert.equal(p.headers['x-total-count'], '4');
  assert.equal((await get({ category: 'nope' })).status, 400);
  assert.equal((await get({ limit: 1000 })).status, 400);
  assert.equal((await get({ page: 0 })).status, 400);
});

test('meta endpoint is not swallowed by /:idOrSlug', async () => {
  const r = await request(app).get('/api/destinations/meta');
  assert.equal(r.status, 200);
  assert.ok(r.body.categories.includes('fort'));
  assert.ok(r.body.regions.includes('Konkan'));
  assert.ok(r.body.seasons.includes('monsoon'));
});

test('get one by slug and by id; unknown -> 404', async () => {
  const bySlug = await request(app).get('/api/destinations/sinhagad-fort');
  assert.equal(bySlug.status, 200);
  assert.equal(bySlug.body._id, created._id);
  const byId = await request(app).get('/api/destinations/' + created._id);
  assert.equal(byId.body.name, 'Sinhagad Fort');
  assert.equal((await request(app).get('/api/destinations/no-such-place')).status, 404);
  assert.equal((await request(app).get('/api/destinations/' + new mongoose.Types.ObjectId())).status, 404);
});

test('update: partial update works, renaming updates the slug, bad values rejected', async () => {
  const put = (b) => request(app).put('/api/destinations/' + created._id).set(auth(adminToken)).send(b);
  const r = await put({ entryFee: 25, timings: '6am-6pm', tips: ['Carry water'] });
  assert.equal(r.status, 200);
  assert.equal(r.body.entryFee, 25);
  assert.equal(r.body.name, 'Sinhagad Fort');           // untouched
  assert.equal(r.body.slug, 'sinhagad-fort');
  assert.equal((await put({ category: 'nope' })).status, 400);
  assert.equal((await put({ name: 'Ajanta Caves' })).status, 409);  // name collision
  const renamed = await put({ name: 'Sinhagad Fort (Pune)' });
  assert.equal(renamed.body.slug, 'sinhagad-fort-pune');
  assert.equal((await request(app).get('/api/destinations/sinhagad-fort-pune')).status, 200);
  assert.equal((await request(app).put('/api/destinations/bad-id').set(auth(adminToken)).send({})).status, 400);
  assert.equal((await request(app).put('/api/destinations/' + new mongoose.Types.ObjectId()).set(auth(adminToken)).send({ name: 'Zed' })).status, 404);
});

test('hidden (isActive:false): gone from public list/detail, visible to admin list', async () => {
  await request(app).put('/api/destinations/' + created._id).set(auth(adminToken)).send({ isActive: false });
  const pub = await request(app).get('/api/destinations');
  assert.equal(pub.body.length, 3);
  assert.equal(pub.headers['x-total-count'], '3');
  assert.equal((await request(app).get('/api/destinations/sinhagad-fort-pune')).status, 404);

  assert.equal((await request(app).get('/api/destinations/admin/all')).status, 401);
  assert.equal((await request(app).get('/api/destinations/admin/all').set(auth(touristToken))).status, 403);
  const adm = await request(app).get('/api/destinations/admin/all').set(auth(adminToken));
  assert.equal(adm.status, 200);
  assert.equal(adm.body.length, 4);
});

test('admin can load ONE destination by id, including a hidden one; everyone else cannot', async () => {
  const get = (id, token) => request(app).get(`/api/destinations/admin/${id}`).set(token ? auth(token) : {});
  const hidden = await Destination.create({ name: 'Secret Cove', shortDescription: 's', description: 'd', category: 'beach', region: 'Konkan', district: 'X', isActive: false });
  assert.equal((await get(hidden._id)).status, 401);
  assert.equal((await get(hidden._id, touristToken)).status, 403);
  assert.equal((await get(hidden._id, guideToken)).status, 403);
  const r = await get(hidden._id, adminToken);
  assert.equal(r.status, 200);
  assert.equal(r.body.name, 'Secret Cove');
  assert.equal(r.body.isActive, false);
  assert.equal((await request(app).get(`/api/destinations/${hidden._id}`)).status, 404);        // the public still cannot see it
  assert.equal((await get(new mongoose.Types.ObjectId(), adminToken)).status, 404);
  assert.equal((await get('bad-id', adminToken)).status, 400);
  assert.equal((await get('admin', adminToken)).status, 400);                                    // not mistaken for /admin/all
  await hidden.deleteOne();
});

test('delete: admin only, then 404', async () => {
  const del = await request(app).delete('/api/destinations/' + created._id).set(auth(adminToken));
  assert.equal(del.status, 200);
  assert.equal(await Destination.countDocuments(), 3);
  assert.equal((await request(app).delete('/api/destinations/' + created._id).set(auth(adminToken))).status, 404);
  assert.equal((await request(app).delete('/api/destinations/bad-id').set(auth(adminToken))).status, 400);
});
