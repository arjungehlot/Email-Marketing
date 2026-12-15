// Access-control tests: no database needed - the User lookup is stubbed and queries are disabled,
// so a request that passes the gate ends in a 500 (no DB) while a blocked one returns 401/403/422.
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

Object.assign(process.env, { JWT_SECRET: 'x'.repeat(24), ENCRYPTION_KEY: 'a'.repeat(64), LINK_SIGNING_SECRET: 'link-secret-1', WEBHOOK_SECRET: 'hook-secret-1', NODE_ENV: 'test', LOG_LEVEL: 'silent' });
mongoose.set('bufferCommands', false);

const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/index.js');
const { MODULE_KEYS } = await import('../src/utils/modules.js');

const users = {};
const mk = (id, over = {}) => (users[id] = { _id: id, role: 'user', status: 'active', permissions: [...MODULE_KEYS], ...over });
mk('full');
mk('lim', { permissions: ['lists'] });
mk('camp', { permissions: ['campaigns'] });
mk('none', { permissions: [] });
mk('susp', { status: 'suspended' });
mk('pend', { status: 'pending' });
mk('sa', { role: 'superadmin', permissions: [] });
mk('pw', { passwordChangedAt: new Date(Date.now() + 60_000) });
User.findById = async (id) => users[id] || null;

const server = createApp().listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
const token = (id) => jwt.sign({ sub: id, role: users[id].role }, process.env.JWT_SECRET);
const call = async (id, method, path, body) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(id ? { Authorization: `Bearer ${token(id)}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return r.status;
};

test('account status is enforced on every request', async () => {
  assert.equal(await call('susp', 'GET', '/api/auth/me'), 403);
  assert.equal(await call('pend', 'GET', '/api/auth/me'), 403);
  assert.equal(await call('pw', 'GET', '/api/auth/me'), 401); // token older than the password change
  assert.equal(await call(null, 'GET', '/api/auth/me'), 401);
});

test('per-feature access', async () => {
  assert.notEqual(await call('full', 'GET', '/api/campaigns'), 403);
  assert.equal(await call('lim', 'GET', '/api/campaigns'), 403);

  assert.notEqual(await call('lim', 'GET', '/api/contacts'), 403);
  assert.equal(await call('lim', 'POST', '/api/contacts', { email: 'a@b.co' }), 403); // ...but not write them
  assert.equal(await call('none', 'GET', '/api/templates'), 403);
  assert.equal(await call('none', 'GET', '/api/analytics'), 403);
  assert.equal(await call('none', 'GET', '/api/email-accounts'), 403);
  assert.equal(await call('none', 'POST', '/api/email-accounts/connect', { provider: 'smtp' }), 403);
});

test('campaign wizard can read what it needs, but not edit it', async () => {
  for (const p of ['/api/lists', '/api/templates', '/api/email-accounts', '/api/timezones']) assert.notEqual(await call('camp', 'GET', p), 403, p);
  assert.equal(await call('camp', 'POST', '/api/lists', { name: 'x' }), 403);
  assert.equal(await call('camp', 'POST', '/api/templates', { name: 'x' }), 403);
  assert.equal(await call('camp', 'DELETE', '/api/email-accounts/507f1f77bcf86cd799439011'), 403);
});

test('admin API is super-admin only', async () => {
  for (const [m, p] of [['GET', '/api/admin/overview'], ['GET', '/api/admin/users'], ['GET', '/api/admin/settings'], ['PUT', '/api/admin/settings']]) {
    assert.equal(await call('full', m, p, m === 'PUT' ? {} : undefined), 403, `${m} ${p}`);
    assert.equal(await call(null, m, p), 401);
  }
  assert.equal(await call('full', 'POST', '/api/admin/users', { name: 'A B', email: 'a@b.co', password: 'Passw0rd!' }), 403);
  assert.equal(await call('full', 'DELETE', '/api/admin/users/507f1f77bcf86cd799439011', { confirmEmail: 'a@b.co' }), 403);
});

test('admin input is validated', async () => {
  const ok = { name: 'Jane Roe', email: 'jane@example.com', password: 'Passw0rd!' };
  assert.equal(await call('sa', 'POST', '/api/admin/users', { ...ok, password: 'short' }), 422);
  assert.equal(await call('sa', 'POST', '/api/admin/users', { ...ok, email: 'nope' }), 422);
  assert.equal(await call('sa', 'POST', '/api/admin/users', { ...ok, permissions: ['campaigns', 'hack'] }), 422);
  assert.equal(await call('sa', 'POST', '/api/admin/users', { ...ok, role: 'owner' }), 422);
  assert.equal(await call('sa', 'PUT', '/api/admin/users/507f1f77bcf86cd799439011', { status: 'deleted' }), 422);
  assert.equal(await call('sa', 'POST', '/api/admin/users/507f1f77bcf86cd799439011/reset-password', { password: 'abc' }), 422);
  assert.equal(await call('sa', 'PUT', '/api/admin/users/not-an-id', {}), 422);
  assert.notEqual(await call('sa', 'POST', '/api/admin/users', ok), 403); // valid input reaches the controller
});

test('dashboard and profile stay available with no features enabled', async () => {
  assert.notEqual(await call('none', 'GET', '/api/dashboard'), 403);
  assert.notEqual(await call('none', 'GET', '/api/settings'), 403);
});
