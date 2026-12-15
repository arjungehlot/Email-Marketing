import { asyncHandler, escapeRegex } from '../utils/helpers.js';
import { listTimezones, resolveLocal, convert, zoneInfo } from '../services/timezone/timezoneService.js';

export const getTimezones = asyncHandler(async (req, res) => {
  let list = listTimezones().map((z) => zoneInfo(z.id)); // refresh clock + DST flag on every call
  if (req.query.search) {
    const re = new RegExp(escapeRegex(req.query.search.replace(/\s+/g, '_')), 'i');
    const re2 = new RegExp(escapeRegex(req.query.search), 'i');
    list = list.filter((z) => re.test(z.id) || re2.test(z.label) || re2.test(z.country) || re2.test(z.abbreviation));
  }
  res.json({ data: list });
});

export const convertTime = asyncHandler(async (req, res) => {
  const { date, time, timeZone, toTimeZones } = req.body;
  res.json(convert({ date, time, zone: timeZone, toZone: toTimeZones }));
});

export const validateTime = asyncHandler(async (req, res) => {
  const { date, time, timeZone } = req.body;
  const r = resolveLocal(date, time, timeZone);
  res.json({ ...r, utc: r.utcISO, alternateUtc: r.alternateUtc?.toISOString(), zone: zoneInfo(timeZone) });
});
