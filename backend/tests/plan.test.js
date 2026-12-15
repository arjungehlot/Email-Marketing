import test from 'node:test';
import assert from 'node:assert/strict';

// campaignService imports env config; give it safe test values (no DB / Redis connection is made by planSchedule)
process.env.JWT_SECRET = 'x'.repeat(20);
process.env.ENCRYPTION_KEY = 'ab'.repeat(32);
process.env.LINK_SIGNING_SECRET = 'secretsecret';
process.env.WEBHOOK_SECRET = 'hooksecret1';
const { planSchedule } = await import('../src/services/campaign/campaignService.js');

const base = {
  sendMode: 'scheduled', campaignTimeZone: 'Asia/Kolkata', startDateTime: '2026-06-10T10:00', localSendTime: '10:00',
  batchSize: 2, batchIntervalMinutes: 15, dailyLimit: 100, allowedDays: [1, 2, 3, 4, 5, 6, 7], allowedStartTime: '00:00', allowedEndTime: '23:59',
};
const contacts = [
  { _id: 1, email: 'a@x.co', timeZone: 'Asia/Kolkata' }, { _id: 2, email: 'b@x.co', timeZone: 'America/New_York' },
  { _id: 3, email: 'c@x.co', timeZone: 'America/Los_Angeles' }, { _id: 4, email: 'd@x.co', timeZone: '' }, { _id: 5, email: 'e@x.co', timeZone: 'Not/AZone' },
];
const now = new Date('2026-06-01T00:00:00Z');

test('Mode A: everyone follows the campaign zone', () => {
  const p = planSchedule({ ...base, schedulingMode: 'campaign_timezone' }, contacts, { now });
  assert.equal(p.groups.length, 1);
  assert.equal(p.groups[0].firstSendUTC, '2026-06-10T04:30:00.000Z'); // 10:00 IST
  assert.equal(p.assignments.filter((a) => a.at.toISOString() === '2026-06-10T04:30:00.000Z').length, 2); // batch of 2
});

test('Mode B: each recipient is sent 10:00 in THEIR zone; missing/invalid zones use the fallback', () => {
  const p = planSchedule({ ...base, schedulingMode: 'recipient_timezone' }, contacts, { now });
  const at = Object.fromEntries(p.groups.map((g) => [g.timeZone, g.firstSendUTC]));
  assert.equal(at['Asia/Kolkata'], '2026-06-10T04:30:00.000Z');
  assert.equal(at['America/New_York'], '2026-06-10T14:00:00.000Z'); // EDT, UTC-4
  assert.equal(at['America/Los_Angeles'], '2026-06-10T17:00:00.000Z'); // PDT, UTC-7
  assert.equal(p.groups.find((g) => g.timeZone === 'Asia/Kolkata').count, 3); // a + d(empty) + e(invalid)
});

test('Mode B: a local time that already passed rolls to the next day for that zone only', () => {
  const late = new Date('2026-06-10T10:00:00Z'); // 15:30 IST (passed), 06:00 EDT (not passed)
  const p = planSchedule({ ...base, schedulingMode: 'recipient_timezone' }, contacts, { now: late });
  const at = Object.fromEntries(p.groups.map((g) => [g.timeZone, g.firstSendUTC]));
  assert.equal(at['Asia/Kolkata'], '2026-06-11T04:30:00.000Z');
  assert.equal(at['America/New_York'], '2026-06-10T14:00:00.000Z');
  assert.ok(p.notes.some((n) => /already passed/.test(n)));
});

test('DST gap produces a user-visible note', () => {
  const p = planSchedule({ ...base, campaignTimeZone: 'America/New_York', startDateTime: '2026-03-08T02:30', schedulingMode: 'campaign_timezone' }, contacts, { now });
  assert.ok(p.notes.some((n) => /does not exist/.test(n)));
});

test('send now ignores the start date but keeps batching', () => {
  const p = planSchedule({ ...base, sendMode: 'now', schedulingMode: 'campaign_timezone' }, contacts, { now });
  assert.equal(p.startUTC.toISOString(), now.toISOString());
  assert.equal(p.estimatedCompletionUTC.getTime() - now.getTime(), 30 * 60_000); // 5 recipients, batches of 2 => 3 batches => +30 min
});
