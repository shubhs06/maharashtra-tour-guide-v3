// Rate limiting is normally OFF in tests; here it is switched on with tiny limits.
process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_IN_TEST = 'true';
process.env.LOGIN_FAIL_LIMIT = '3';
process.env.REGISTER_LIMIT = '2';
process.env.GENERAL_RATE_LIMIT = '30';
process.env.TRUST_PROXY = '1';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
const MONGO = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/mtg_test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');

// Each test uses its own "visitor address" (the proxy header Render adds), so counters never overlap
const from = (ip) => ({ 'X-Forwarded-For': ip });
const login = (ip, password) => request(app).post('/api/auth/login').set(from(ip)).send({ email: 'user@t.com', password });
let token;

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  await User.syncIndexes();
  await User.create({ name: 'User', email: 'user@t.com', password: 'Passw0rdX', role: 'tourist' });
  token = (await login('9.9.9.9', 'Passw0rdX')).body.token;
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('failed logins are limited per visitor: 3 wrong passwords, then even the right one is refused for a while', async () => {
  for (let i = 0; i < 3; i++) assert.equal((await login('1.1.1.1', 'wrong-pass1')).status, 400);
  const blocked = await login('1.1.1.1', 'wrong-pass1');
  assert.equal(blocked.status, 429);
  assert.match(blocked.body.message, /Too many failed login attempts/);
  assert.equal((await login('1.1.1.1', 'Passw0rdX')).status, 429);
  assert.ok(blocked.headers['ratelimit-limit'] && blocked.headers['retry-after']);   // clients are told the limit and when to retry
});

test('one visitor being locked out does not affect anyone else (each real IP counts separately behind the proxy)', async () => {
  for (let i = 0; i < 4; i++) await login('2.2.2.2', 'wrong-pass1');
  assert.equal((await login('2.2.2.2', 'Passw0rdX')).status, 429);
  assert.equal((await login('3.3.3.3', 'Passw0rdX')).status, 200);
});

test('SUCCESSFUL logins are never counted, however many', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await login('4.4.4.4', 'Passw0rdX')).status, 200);
  assert.equal((await login('4.4.4.4', 'wrong-pass1')).status, 400);              // counter still has all its room
});

test('/auth/me (called on every page load) is NOT affected by the login limit', async () => {
  for (let i = 0; i < 4; i++) await login('5.5.5.5', 'wrong-pass1');              // this visitor is locked out of logging in...
  assert.equal((await login('5.5.5.5', 'Passw0rdX')).status, 429);
  for (let i = 0; i < 12; i++) {                                                 // ...but their saved session keeps working
    const me = await request(app).get('/api/auth/me').set(from('5.5.5.5')).set('Authorization', `Bearer ${token}`);
    assert.equal(me.status, 200, `request ${i + 1}`);
  }
});

test('registration has its own, roomier limit', async () => {
  const reg = (ip, n) => request(app).post('/api/auth/register').set(from(ip)).send({ name: `Person ${n}`, email: `p${ip}-${n}@t.com`, password: 'Passw0rdX' });
  assert.equal((await reg('6.6.6.6', 1)).status, 201);
  assert.equal((await reg('6.6.6.6', 2)).status, 201);
  const third = await reg('6.6.6.6', 3);
  assert.equal(third.status, 429);
  assert.match(third.body.message, /Too many accounts/);
  assert.equal((await reg('7.7.7.7', 1)).status, 201);                            // a different network is fine
});

test('other endpoints (e.g. browsing) are not hit by the login/register limits', async () => {
  for (let i = 0; i < 4; i++) await login('8.8.8.8', 'wrong-pass1');
  for (let i = 0; i < 8; i++) assert.equal((await request(app).get('/api/guides').set(from('8.8.8.8'))).status, 200);
});

test('the general limit still stops a flood from one visitor, without affecting another', async () => {
  const hit = (ip) => request(app).get('/api/guides').set(from(ip));
  for (let i = 0; i < 30; i++) assert.equal((await hit('11.0.0.1')).status, 200, `request ${i + 1}`);
  const blocked = await hit('11.0.0.1');
  assert.equal(blocked.status, 429);
  assert.equal((await hit('11.0.0.2')).status, 200);
});

test('trust proxy: the visitor address comes from X-Forwarded-For (and a spoofed leftmost value is ignored)', async () => {
  // With one trusted proxy, the address added by the proxy is the LAST entry. Extra fake entries in front are ignored.
  for (let i = 0; i < 4; i++) await login('10.0.0.1', 'wrong-pass1');
  const spoofed = await request(app).post('/api/auth/login').set('X-Forwarded-For', '203.0.113.99, 10.0.0.1').send({ email: 'user@t.com', password: 'Passw0rdX' });
  assert.equal(spoofed.status, 429);                                              // still counted as 10.0.0.1: spoofing does not reset the limit
});
