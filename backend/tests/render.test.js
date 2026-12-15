import test from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET = 'x'.repeat(40); process.env.ENCRYPTION_KEY = 'a'.repeat(64);
process.env.LINK_SIGNING_SECRET = 'link-secret'; process.env.WEBHOOK_SECRET = 'hook-secret'; process.env.LOG_LEVEL = 'silent';
const { renderVars } = await import('../src/services/email/renderService.js');

test('plain variables still work', () => assert.equal(renderVars('Hi {{firstName}}!', { firstName: 'Asha' }), 'Hi Asha!'));
test('fallback is used when the value is empty or missing', () => {
  assert.equal(renderVars('Hi {{firstName|there}},', { firstName: '' }), 'Hi there,');
  assert.equal(renderVars('Hi {{ firstName | there }},', {}), 'Hi there,');
  assert.equal(renderVars('Hi {{firstName|there}},', { firstName: 'Asha' }), 'Hi Asha,');
});
test('empty value without fallback renders nothing; html mode escapes', () => {
  assert.equal(renderVars('Hi {{firstName}},', {}), 'Hi ,');
  assert.equal(renderVars('{{company|your company}}', { company: '<b>X</b>' }, { html: true }), '&lt;b&gt;X&lt;/b&gt;');
});
