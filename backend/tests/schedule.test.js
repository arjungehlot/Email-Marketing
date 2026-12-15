import test from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { resolveLocal, convert, isValidZone } from '../src/services/timezone/timezoneService.js';
import { computeSchedule } from '../src/services/scheduler/scheduleCalculator.js';

test('India 10:00 AM is 04:30 UTC (no fixed offsets used)', () => {
  const r = resolveLocal('2026-03-10', '10:00', 'Asia/Kolkata');
  assert.equal(r.status, 'ok');
  assert.equal(r.utcISO, '2026-03-10T04:30:00.000Z');
});

test('New York follows DST: winter UTC-5, summer UTC-4', () => {
  assert.equal(resolveLocal('2026-01-15', '10:00', 'America/New_York').utcISO, '2026-01-15T15:00:00.000Z');
  assert.equal(resolveLocal('2026-07-15', '10:00', 'America/New_York').utcISO, '2026-07-15T14:00:00.000Z');
});

test('Phoenix has no DST', () => {
  assert.equal(resolveLocal('2026-07-15', '10:00', 'America/Phoenix').utcISO, '2026-07-15T17:00:00.000Z');
  assert.equal(resolveLocal('2026-01-15', '10:00', 'America/Phoenix').utcISO, '2026-01-15T17:00:00.000Z');
});

test('spring-forward gap is reported as nonexistent', () => {
  const r = resolveLocal('2026-03-08', '02:30', 'America/New_York'); // clocks jump 02:00 -> 03:00
  assert.equal(r.status, 'nonexistent');
  assert.match(r.message, /does not exist/);
});

test('fall-back overlap is reported as ambiguous and uses the first occurrence', () => {
  const r = resolveLocal('2026-11-01', '01:30', 'America/New_York');
  assert.equal(r.status, 'ambiguous');
  assert.equal(r.utcISO, '2026-11-01T05:30:00.000Z'); // EDT first
  assert.equal(r.alternateUtc.toISOString(), '2026-11-01T06:30:00.000Z');
});

test('recipient local time: same wall-clock, different UTC instants', () => {
  const zones = ['Asia/Kolkata', 'America/New_York', 'America/Los_Angeles'];
  const utc = zones.map((z) => resolveLocal('2026-06-01', '10:00', z).utcISO);
  assert.equal(new Set(utc).size, 3);
  for (const z of zones) assert.equal(DateTime.fromISO(resolveLocal('2026-06-01', '10:00', z).utcISO).setZone(z).toFormat('HH:mm'), '10:00');
});

test('convert returns target zones', () => {
  const r = convert({ date: '2026-06-01', time: '10:00', zone: 'Asia/Kolkata', toZone: ['America/New_York'] });
  assert.equal(r.conversions[0].local, '2026-06-01T00:30'); // 10:00 IST = 04:30 UTC = 00:30 EDT
});

test('batches: 45 recipients, batch 20, every 15 min', () => {
  const start = resolveLocal('2026-06-01', '10:00', 'Asia/Kolkata').utc;
  const t = computeSchedule({ count: 45, startUTC: start, timeZone: 'Asia/Kolkata', batchSize: 20, intervalMinutes: 15 });
  const mins = t.map((d) => (d - start) / 60000);
  assert.deepEqual([mins[0], mins[19], mins[20], mins[39], mins[40], mins[44]], [0, 0, 15, 15, 30, 30]);
});

test('daily limit rolls over to the next day at the window start', () => {
  const start = resolveLocal('2026-06-01', '10:00', 'Asia/Kolkata').utc;
  const t = computeSchedule({ count: 30, startUTC: start, timeZone: 'Asia/Kolkata', batchSize: 10, intervalMinutes: 5, dailyLimit: 20, allowedStart: '09:00', allowedEnd: '18:00' });
  const local = t.map((d) => DateTime.fromJSDate(d, { zone: 'Asia/Kolkata' }));
  assert.equal(local[19].toISODate(), '2026-06-01');
  assert.equal(local[20].toISODate(), '2026-06-02');
  assert.equal(local[20].toFormat('HH:mm'), '09:00');
});

test('allowed weekdays skip the weekend', () => {
  const start = resolveLocal('2026-06-05', '17:30', 'America/New_York').utc; // a Friday
  const t = computeSchedule({ count: 3, startUTC: start, timeZone: 'America/New_York', batchSize: 1, intervalMinutes: 60, allowedDays: [1, 2, 3, 4, 5], allowedStart: '09:00', allowedEnd: '18:00' });
  const local = t.map((d) => DateTime.fromJSDate(d, { zone: 'America/New_York' }));
  assert.equal(local[0].toFormat('ccc HH:mm'), 'Fri 17:30');
  assert.equal(local[1].weekday, 1); // Monday 09:00
  assert.equal(local[1].toFormat('HH:mm'), '09:00');
});

test('zone validation', () => {
  assert.ok(isValidZone('Asia/Kolkata'));
  assert.ok(!isValidZone('Mars/Olympus'));
});
