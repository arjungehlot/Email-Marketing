import test from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET = 'x'.repeat(40); process.env.ENCRYPTION_KEY = 'a'.repeat(64);
process.env.LINK_SIGNING_SECRET = 'link-secret'; process.env.WEBHOOK_SECRET = 'hook-secret'; process.env.LOG_LEVEL = 'silent';
const { guessMapping, splitFullName } = await import('../src/controllers/contactController.js');

test('common header spellings are recognised', () => {
  assert.deepEqual(guessMapping(['First Name', 'Last Name', 'Email Address', 'Company Name']), { firstName: 0, lastName: 1, email: 2, company: 3 });
  assert.equal(guessMapping(['first_name*', 'E-mail']).firstName, 0);
  assert.equal(guessMapping(['FIRSTNAME', 'Email']).firstName, 0);
  assert.equal(guessMapping(['Given Name', 'Surname', 'Mail']).lastName, 1);
});
test('a single full-name column is mapped and split', () => {
  for (const h of ['Name', 'Full Name', 'Contact Name', 'Contact Person']) assert.equal(guessMapping([h, 'Email']).fullName, 0, h);
  assert.deepEqual(splitFullName('Aarav Kumar Sharma'), { firstName: 'Aarav', lastName: 'Kumar Sharma' });
  assert.deepEqual(splitFullName('  Priya '), { firstName: 'Priya', lastName: '' });
  assert.deepEqual(splitFullName('info@x.com'), { firstName: '', lastName: '' });
});
test('first-name column wins over a full-name column', () => {
  const m = guessMapping(['Name', 'First Name', 'Email']);
  assert.equal(m.firstName, 1); assert.equal('fullName' in m, false);
});
