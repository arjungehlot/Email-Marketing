import { DateTime, IANAZone } from 'luxon';

/**
 * Time zone helpers. Everything is based on IANA identifiers + Luxon (which uses the
 * platform tz database), so daylight saving changes are handled automatically.
 * No fixed offsets are ever hard-coded.
 */

export const COMMON_ZONES = [
  { id: 'Asia/Kolkata', group: 'India', country: 'India', countryCode: 'IN', label: 'India' },
  { id: 'America/New_York', group: 'USA', country: 'United States', countryCode: 'US', label: 'Eastern Time' },
  { id: 'America/Chicago', group: 'USA', country: 'United States', countryCode: 'US', label: 'Central Time' },
  { id: 'America/Denver', group: 'USA', country: 'United States', countryCode: 'US', label: 'Mountain Time' },
  { id: 'America/Los_Angeles', group: 'USA', country: 'United States', countryCode: 'US', label: 'Pacific Time' },
  { id: 'America/Phoenix', group: 'USA', country: 'United States', countryCode: 'US', label: 'Arizona Time' },
  { id: 'America/Anchorage', group: 'USA', country: 'United States', countryCode: 'US', label: 'Alaska Time' },
  { id: 'Pacific/Honolulu', group: 'USA', country: 'United States', countryCode: 'US', label: 'Hawaii Time' },
  { id: 'Europe/London', group: 'Other', country: 'United Kingdom', countryCode: 'GB', label: 'London' },
  { id: 'Europe/Paris', group: 'Other', country: 'France', countryCode: 'FR', label: 'Paris' },
  { id: 'Asia/Dubai', group: 'Other', country: 'United Arab Emirates', countryCode: 'AE', label: 'Dubai' },
  { id: 'Asia/Singapore', group: 'Other', country: 'Singapore', countryCode: 'SG', label: 'Singapore' },
  { id: 'Australia/Sydney', group: 'Other', country: 'Australia', countryCode: 'AU', label: 'Sydney' },
  { id: 'UTC', group: 'Other', country: 'Universal', countryCode: '', label: 'Coordinated Universal Time' },
];
const COMMON_BY_ID = new Map(COMMON_ZONES.map((z) => [z.id, z]));

export const isValidZone = (z) => typeof z === 'string' && z.length > 0 && IANAZone.isValidZone(z);

const fmtOffset = (minutes) => {
  const sign = minutes < 0 ? '-' : '+';
  const a = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
};

/** Short abbreviation (IST, EST/EDT, ...). Falls back to the offset when the platform has no short name. */
export function abbreviationFor(zone, atMillis = Date.now()) {
  const dt = DateTime.fromMillis(atMillis, { zone });
  const abbr = dt.offsetNameShort;
  return abbr && !abbr.startsWith('GMT') ? abbr : abbr === 'GMT' && zone === 'UTC' ? 'UTC' : abbr || fmtOffset(dt.offset);
}

export function zoneInfo(zone, atMillis = Date.now()) {
  const dt = DateTime.fromMillis(atMillis, { zone });
  const common = COMMON_BY_ID.get(zone);
  const region = zone.includes('/') ? zone.split('/')[0] : 'Other';
  return {
    id: zone,
    label: common ? `${zone} — ${common.country} (${abbreviationFor(zone, atMillis)})` : `${zone.replace(/_/g, ' ')} (${abbreviationFor(zone, atMillis)})`,
    group: common?.group || region,
    country: common?.country || '',
    common: !!common,
    abbreviation: abbreviationFor(zone, atMillis),
    offsetMinutes: dt.offset,
    offset: fmtOffset(dt.offset),
    isDST: dt.isInDST,
    observesDST: dt.zone.type === 'iana' ? hasDST(zone, atMillis) : false,
    currentTime: dt.toFormat('ccc, dd LLL yyyy hh:mm a'),
  };
}

function hasDST(zone, atMillis) {
  const y = DateTime.fromMillis(atMillis, { zone }).year;
  const jan = DateTime.fromObject({ year: y, month: 1, day: 1 }, { zone }).offset;
  const jul = DateTime.fromObject({ year: y, month: 7, day: 1 }, { zone }).offset;
  return jan !== jul;
}

let cache = { at: 0, list: null };
export function listTimezones() {
  if (cache.list && Date.now() - cache.at < 60_000) return cache.list;
  let ids = [];
  try {
    ids = Intl.supportedValuesOf('timeZone');
  } catch {
    ids = COMMON_ZONES.map((z) => z.id);
  }
  const set = new Set([...COMMON_ZONES.map((z) => z.id), ...ids, 'UTC']);
  const list = [...set].filter(isValidZone).map((id) => zoneInfo(id));
  list.sort((a, b) => Number(b.common) - Number(a.common) || a.group.localeCompare(b.group) || a.id.localeCompare(b.id));
  cache = { at: Date.now(), list };
  return list;
}

const WALL_FMT = "yyyy-MM-dd'T'HH:mm";

/**
 * Resolve a wall-clock date/time in an IANA zone to a UTC instant, detecting DST edge cases.
 *  - status "ok":          unique instant
 *  - status "nonexistent": the wall time is skipped by a spring-forward gap. `utc` is the instant shifted forward.
 *  - status "ambiguous":   the wall time happens twice (fall-back). `utc` is the FIRST occurrence; `alternateUtc` the second.
 *  - status "invalid":     bad input.
 */
export function resolveLocal(date, time, zone) {
  if (!isValidZone(zone)) return { status: 'invalid', valid: false, message: `Unknown time zone "${zone}"` };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^\d{2}:\d{2}$/.test(time || '')) {
    return { status: 'invalid', valid: false, message: 'Date must be YYYY-MM-DD and time HH:mm' };
  }
  const wall = `${date}T${time}`;
  const wallAsUtc = DateTime.fromISO(wall, { zone: 'utc' });
  if (!wallAsUtc.isValid) return { status: 'invalid', valid: false, message: 'Invalid date or time' };

  const base = wallAsUtc.toMillis();
  const offsets = new Set(
    [-36, -12, 0, 12, 36].map((h) => DateTime.fromMillis(base + h * 3600_000, { zone }).offset)
  );
  const candidates = [...offsets]
    .map((off) => base - off * 60_000)
    .filter((ms) => DateTime.fromMillis(ms, { zone }).toFormat(WALL_FMT) === wall)
    .sort((a, b) => a - b);

  const abbr = (ms) => abbreviationFor(zone, ms);
  if (candidates.length === 1) {
    const ms = candidates[0];
    return { status: 'ok', valid: true, utc: new Date(ms), utcISO: new Date(ms).toISOString(), offset: fmtOffset(DateTime.fromMillis(ms, { zone }).offset), abbreviation: abbr(ms), isDST: DateTime.fromMillis(ms, { zone }).isInDST, message: 'OK' };
  }
  if (candidates.length > 1) {
    const [first, second] = candidates;
    return {
      status: 'ambiguous', valid: true, utc: new Date(first), utcISO: new Date(first).toISOString(), alternateUtc: new Date(second),
      offset: fmtOffset(DateTime.fromMillis(first, { zone }).offset), abbreviation: abbr(first), isDST: DateTime.fromMillis(first, { zone }).isInDST,
      message: `${time} on ${date} happens twice in ${zone} (daylight saving ends). The first occurrence (${abbr(first)}) will be used.`,
    };
  }
  // nonexistent: Luxon shifts forward past the gap
  const shifted = DateTime.fromISO(wall, { zone });
  return {
    status: 'nonexistent', valid: true, utc: shifted.toUTC().toJSDate(), utcISO: shifted.toUTC().toISO(), offset: fmtOffset(shifted.offset), abbreviation: abbr(shifted.toMillis()), isDST: shifted.isInDST,
    resolvedLocal: shifted.toFormat(WALL_FMT),
    message: `${time} on ${date} does not exist in ${zone} (clocks spring forward). It will run at ${shifted.toFormat('HH:mm')} instead.`,
  };
}

/** Convert a wall-clock time in one zone to another zone (and UTC). */
export function convert({ date, time, zone, toZone }) {
  const r = resolveLocal(date, time, zone);
  if (!r.valid) return r;
  const out = { ...r, fromZone: zone, utc: r.utcISO, local: `${date}T${time}` };
  delete out.alternateUtc;
  const targets = (Array.isArray(toZone) ? toZone : toZone ? [toZone] : []).filter(isValidZone);
  out.conversions = targets.map((tz) => {
    const dt = DateTime.fromJSDate(r.utc, { zone: tz });
    return { zone: tz, local: dt.toFormat(WALL_FMT), display: dt.toFormat('ccc dd LLL yyyy, hh:mm a'), abbreviation: abbreviationFor(tz, r.utc.getTime()), offset: fmtOffset(dt.offset) };
  });
  return out;
}

export const formatInZone = (date, zone, fmt = 'dd LLL yyyy, hh:mm a') => DateTime.fromJSDate(new Date(date), { zone }).toFormat(fmt);

export const todayIn = (zone) => DateTime.now().setZone(zone).toISODate();

/** Rough country guess for analytics when a contact has no country - derived from the tz id's common-zone table. */
export const countryForZone = (zone) => COMMON_BY_ID.get(zone)?.country || '';
