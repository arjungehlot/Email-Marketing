import test from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET = 'x'.repeat(40); process.env.ENCRYPTION_KEY = 'a'.repeat(64);
process.env.LINK_SIGNING_SECRET = 'link-secret'; process.env.WEBHOOK_SECRET = 'hook-secret'; process.env.LOG_LEVEL = 'silent';
const { buildMessage } = await import('../src/services/email/renderService.js');

const user = { _id: 'u1', settings: { companyName: 'Acme', trackOpens: false, trackClicks: false } };
const mk = (htmlBody, subject = 'Hello {{firstName|there}}') => buildMessage({ campaign: { subject, htmlBody }, contact: { _id: 'c1', email: 'a@b.com', firstName: '' }, user, forTest: true });

test('empty first name falls back in subject and body', () => {
  const m = mk('<body><p>Hi {{firstName|there}},</p></body>');
  assert.equal(m.subject, '[TEST] Hello there');
  assert.match(m.html, /Hi there,/);
});
test('plain messages get a left-aligned footer, designed ones stay centered', () => {
  assert.match(mk('<body><!--mf-plain--><p>x</p></body>').html, /align="left"/);
  assert.match(mk('<body><p>x</p></body>').html, /align="center"/);
});
