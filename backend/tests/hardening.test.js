import test from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET = 'x'.repeat(40); process.env.ENCRYPTION_KEY = 'a'.repeat(64);
process.env.LINK_SIGNING_SECRET = 'link-secret'; process.env.WEBHOOK_SECRET = 'hook-secret'; process.env.LOG_LEVEL = 'silent';
const { stripOperators } = await import('../src/app.js');

test('stripOperators removes $ and dotted keys recursively', () => {
  const o = stripOperators({ email: { $ne: null }, a: { b: { $gt: 1, ok: 2 } }, 'x.y': 1, list: [{ $where: 'x', n: 1 }] });
  assert.deepEqual(o, { email: {}, a: { b: { ok: 2 } }, list: [{ n: 1 }] });
});
test('stripOperators leaves normal data alone', () => {
  assert.deepEqual(stripOperators({ name: 'Jo', tags: ['a', 'b'], n: 3 }), { name: 'Jo', tags: ['a', 'b'], n: 3 });
});
