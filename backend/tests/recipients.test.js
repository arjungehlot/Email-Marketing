import test from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET = 'x'.repeat(40); process.env.ENCRYPTION_KEY = 'a'.repeat(64);
process.env.LINK_SIGNING_SECRET = 'link-secret'; process.env.WEBHOOK_SECRET = 'hook-secret'; process.env.LOG_LEVEL = 'silent';
const { applyRecipientRules } = await import('../src/services/campaign/campaignService.js');
const { bulkContactSchema } = await import('../src/validators/index.js');

const mk = (n) => Array.from({ length: n }, (_, i) => ({ _id: String(i), email: `u${i}@x.com` }));

test('duplicate emails (any case / spacing) are sent once', () => {
  const r = applyRecipientRules([{ email: 'A@x.com' }, { email: ' a@x.com ' }, { email: 'b@x.com' }, { email: '' }], null, {});
  assert.deepEqual(r.list.map((c) => c.email.trim().toLowerCase()), ['a@x.com', 'b@x.com']);
});
test('recipientLimit sends only the first N, in order', () => {
  const r = applyRecipientRules(mk(107), null, { recipientLimit: 20 });
  assert.equal(r.list.length, 20); assert.equal(r.list[0].email, 'u0@x.com'); assert.equal(r.baseCount, 107);
});
test('skipPreviouslyEmailed continues where the last campaign stopped', () => {
  const emailed = new Set(mk(20).map((c) => c.email));
  const r = applyRecipientRules(mk(107), emailed, { skipPreviouslyEmailed: true, recipientLimit: 20 });
  assert.equal(r.alreadyEmailed, 20); assert.equal(r.list[0].email, 'u20@x.com'); assert.equal(r.list.length, 20);
});
test('skip is off by default and limit 0 means everyone', () => {
  const r = applyRecipientRules(mk(5), new Set(['u0@x.com']), { recipientLimit: 0 });
  assert.equal(r.list.length, 5);
});
test('bulk action accepts ids or a filter, but not neither', () => {
  assert.ok(bulkContactSchema.safeParse({ action: 'addTags', tags: ['a'], filter: { tag: 'dubai' } }).success);
  assert.ok(bulkContactSchema.safeParse({ action: 'delete', ids: ['507f1f77bcf86cd799439011'] }).success);
  assert.ok(!bulkContactSchema.safeParse({ action: 'delete' }).success);
});

test('demo account is not usable unless demo mode is on', async () => {
  const { accountUsable } = await import('../src/services/campaign/campaignService.js');
  assert.equal(accountUsable({ enabled: true, provider: 'smtp' }), true);
  assert.equal(accountUsable({ enabled: true, provider: 'demo' }), false); // EMAIL_DEMO_MODE defaults to false
  assert.equal(accountUsable({ enabled: false, provider: 'smtp' }), false);
  assert.equal(accountUsable(null), false);
});
