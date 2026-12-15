import { DateTime } from 'luxon';

const hm = (s) => {
  const [h, m] = String(s || '00:00').split(':').map(Number);
  return { hour: h || 0, minute: m || 0, second: 0, millisecond: 0 };
};

/**
 * Compute the UTC send instant for each of `count` recipients, honouring batches, intervals,
 * a daily limit, allowed weekdays and an allowed sending window. All window logic is evaluated
 * in `timeZone` (DST-aware through Luxon), the result is plain UTC Dates.
 *
 * @returns {Date[]} length === count, non-decreasing
 */
export function computeSchedule({
  count,
  startUTC,
  timeZone,
  batchSize = 20,
  intervalMinutes = 15,
  dailyLimit = 0,
  allowedDays = [1, 2, 3, 4, 5, 6, 7],
  allowedStart = '00:00',
  allowedEnd = '23:59',
  alreadySentFirstDay = 0,
}) {
  const out = [];
  if (!count) return out;
  if (!allowedDays?.length) throw new Error('At least one sending weekday must be allowed');
  const batch = Math.max(1, batchSize | 0);
  const winStart = (d) => d.set(hm(allowedStart));
  const winEnd = (d) => d.set(hm(allowedEnd));
  const nextDay = (d) => winStart(d.plus({ days: 1 }).startOf('day'));
  if (winStart(DateTime.now().setZone(timeZone)) > winEnd(DateTime.now().setZone(timeZone))) {
    throw new Error('Allowed start time must be before the allowed end time');
  }

  let cursor = DateTime.fromJSDate(new Date(startUTC), { zone: timeZone }).set({ second: 0, millisecond: 0 });
  let dayKey = null;
  let sentToday = 0;
  let firstDay = true;
  let guard = 0;

  while (out.length < count) {
    if (++guard > 500_000) throw new Error('Unable to build a schedule with the given limits');
    if (!allowedDays.includes(cursor.weekday)) {
      cursor = nextDay(cursor);
      continue;
    }
    const ws = winStart(cursor);
    if (cursor < ws) cursor = ws;
    if (cursor > winEnd(cursor)) {
      cursor = nextDay(cursor);
      continue;
    }
    const key = cursor.toISODate();
    if (key !== dayKey) {
      dayKey = key;
      sentToday = firstDay ? alreadySentFirstDay : 0;
      firstDay = false;
    }
    const room = dailyLimit > 0 ? dailyLimit - sentToday : Infinity;
    if (room <= 0) {
      cursor = nextDay(cursor);
      continue;
    }
    const n = Math.min(batch, room, count - out.length);
    const when = cursor.toUTC().toJSDate();
    for (let i = 0; i < n; i++) out.push(when);
    sentToday += n;
    cursor = cursor.plus({ minutes: Math.max(0, intervalMinutes) });
  }
  return out;
}
