import multer from 'multer';
import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { Contact, ContactList, Suppression, logActivity } from '../models/index.js';
import { env } from '../config/env.js';
import { HttpError, asyncHandler, parsePagination, pageMeta, escapeRegex, parseSort, isEmail } from '../utils/helpers.js';
import { isValidZone } from '../services/timezone/timezoneService.js';

const FIELDS = ['firstName', 'lastName', 'fullName', 'email', 'company', 'phone', 'country', 'tags', 'timeZone'];

const ALLOWED_EXT = /\.(csv|xlsx)$/i;
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => (ALLOWED_EXT.test(file.originalname) ? cb(null, true) : cb(new HttpError(400, 'Only .csv and .xlsx files are supported'))),
});

function buildFilter(userId, q) {
  const f = { userId };
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search.trim()), 'i');
    f.$or = [{ firstName: re }, { lastName: re }, { email: re }, { company: re }];
  }
  if (q.listId) f.lists = q.listId;
  if (q.tag) f.tags = q.tag;
  if (q.status) f.subscriptionStatus = q.status;
  if (q.consent) f.consentStatus = q.consent;
  if (q.timeZone) f.timeZone = q.timeZone;
  return f;
}

export const listContacts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = buildFilter(req.user._id, req.query);
  const sort = parseSort(req.query, ['createdAt', 'email', 'firstName', 'company', 'subscriptionStatus']);
  const [data, total, named] = await Promise.all([
    Contact.find(filter).sort(sort).skip(skip).limit(limit).lean({ flattenMaps: true }),
    Contact.countDocuments(filter),
    Contact.exists({ userId: req.user._id, $or: [{ firstName: { $ne: '' } }, { lastName: { $ne: '' } }] }), // lets the UI hide an all-empty Name column
  ]);
  res.json({ data, pagination: pageMeta(page, limit, total), hasNames: !!named });
});

export const tagsList = asyncHandler(async (req, res) => {
  res.json({ data: (await Contact.distinct('tags', { userId: req.user._id })).filter(Boolean).sort() });
});

export const createContact = asyncHandler(async (req, res) => {
  const b = req.body;
  if (await Contact.exists({ userId: req.user._id, email: b.email })) throw new HttpError(409, 'A contact with this email already exists');
  const suppressed = await Suppression.findOne({ userId: req.user._id, email: b.email });
  const { consentGranted, consentSource, ...rest } = b;
  const contact = await Contact.create({
    ...rest,
    userId: req.user._id,
    consentStatus: consentGranted ? 'granted' : 'unknown',
    consentSource: consentGranted ? consentSource : '',
    consentAt: consentGranted ? new Date() : undefined,
    subscriptionStatus: suppressed ? (suppressed.reason === 'hard_bounce' ? 'bounced' : suppressed.reason === 'complaint' ? 'complained' : 'unsubscribed') : 'subscribed',
  });
  await logActivity(req.user._id, 'contact.created', `Contact ${contact.email} added (${consentGranted ? 'consent recorded' : 'no consent recorded'})`, { entityType: 'Contact', entityId: contact._id });
  res.status(201).json({ data: contact });
});

export const updateContact = asyncHandler(async (req, res) => {
  const { consentGranted, consentSource, subscriptionStatus, ...rest } = req.body;
  const contact = await Contact.findOne({ _id: req.params.id, userId: req.user._id });
  if (!contact) throw new HttpError(404, 'Contact not found');
  if (rest.email && rest.email !== contact.email && (await Contact.exists({ userId: req.user._id, email: rest.email }))) throw new HttpError(409, 'Another contact already uses this email');
  Object.assign(contact, rest);
  if (consentGranted === true && contact.consentStatus !== 'granted') {
    Object.assign(contact, { consentStatus: 'granted', consentSource: consentSource || 'manual update', consentAt: new Date() });
  } else if (consentGranted === false && contact.consentStatus === 'granted') {
    contact.consentStatus = 'withdrawn';
  }
  if (subscriptionStatus === 'unsubscribed') {
    contact.subscriptionStatus = 'unsubscribed';
    contact.unsubscribedAt = new Date();
    await Suppression.updateOne({ userId: req.user._id, email: contact.email }, { $setOnInsert: { userId: req.user._id, email: contact.email, reason: 'manual', source: 'contact edit' } }, { upsert: true });
  } else if (subscriptionStatus === 'subscribed') {
    if (await Suppression.exists({ userId: req.user._id, email: contact.email })) throw new HttpError(409, 'This address is on the suppression list. Remove it there first.');
    contact.subscriptionStatus = 'subscribed';
  }
  await contact.save();
  res.json({ data: contact });
});

export const deleteContact = asyncHandler(async (req, res) => {
  const r = await Contact.deleteOne({ _id: req.params.id, userId: req.user._id });
  if (!r.deletedCount) throw new HttpError(404, 'Contact not found');
  res.json({ message: 'Contact deleted' });
});

export const bulkAction = asyncHandler(async (req, res) => {
  const { ids, filter: sel, action, tags, timeZone, listId } = req.body;
  const filter = ids?.length ? { _id: { $in: ids }, userId: req.user._id } : buildFilter(req.user._id, sel || {});
  let result;
  switch (action) {
    case 'addTags':
      if (!tags?.length) throw new HttpError(422, 'Provide at least one tag');
      result = await Contact.updateMany(filter, { $addToSet: { tags: { $each: tags } } });
      break;
    case 'removeTags':
      if (!tags?.length) throw new HttpError(422, 'Provide at least one tag');
      result = await Contact.updateMany(filter, { $pull: { tags: { $in: tags } } });
      break;
    case 'setTimeZone':
      if (!timeZone) throw new HttpError(422, 'Provide a time zone');
      result = await Contact.updateMany(filter, { $set: { timeZone } });
      break;
    case 'addToList':
    case 'removeFromList': {
      if (!listId || !(await ContactList.exists({ _id: listId, userId: req.user._id }))) throw new HttpError(404, 'List not found');
      result = await Contact.updateMany(filter, action === 'addToList' ? { $addToSet: { lists: listId } } : { $pull: { lists: listId } });
      break;
    }
    case 'delete':
      result = await Contact.deleteMany(filter);
      return res.json({ affected: result.deletedCount });
    default:
      throw new HttpError(400, 'Unknown action');
  }
  res.json({ affected: result.modifiedCount });
});

// ---------------------------------------------------------------- import
async function readRows(file) {
  const name = file.originalname.toLowerCase();
  let rows;
  if (name.endsWith('.csv')) {
    try {
      rows = parseCsv(file.buffer.toString('utf8').replace(/^﻿/, ''), { columns: false, skip_empty_lines: true, relax_column_count: true, trim: true });
    } catch (e) {
      throw new HttpError(400, `Could not read the CSV file: ${e.message}`);
    }
  } else {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(file.buffer);
    } catch {
      throw new HttpError(400, 'Could not read the XLSX file. Is it a valid Excel workbook?');
    }
    const ws = wb.worksheets[0];
    if (!ws) throw new HttpError(400, 'The workbook has no sheets');
    rows = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals = row.values.slice(1).map((v) => (v == null ? '' : typeof v === 'object' ? v.text || v.result || (v.hyperlink ? v.text : '') || '' : String(v)).toString().trim());
      rows.push(vals);
    });
  }
  if (rows.length < 2) throw new HttpError(400, 'The file needs a header row and at least one data row');
  if (rows.length - 1 > env.MAX_IMPORT_ROWS) throw new HttpError(400, `Too many rows (max ${env.MAX_IMPORT_ROWS})`);
  const headers = rows[0].map((h) => String(h).trim());
  return { headers, data: rows.slice(1) };
}

// Headers are compared after dropping spaces, punctuation and case, so "First Name", "first_name*" and "FIRSTNAME" are the same.
const GUESS = {
  firstName: /^(first(name)?|firstnames?|given(name)?|fname|forename|contactfirstname|personfirstname)$/,
  lastName: /^(last(name)?|lastnames?|surname|familyname|lname|secondname|contactlastname)$/,
  fullName: /^(name|fullname|contactname|contactperson|person|personname|customername|clientname|owner|ownername|prospectname|leadname)$/,
  email: /^(e?mail|emailaddress|emailid|mailid|workemail|businessemail|contactemail)$/,
  company: /^(company|companyname|organi[sz]ation|organi[sz]ationname|business|businessname|firm|employer|agency|agencyname)$/,
  phone: /^(phone|phonenumber|mobile|mobilenumber|telephone|tel|contactnumber|whatsapp)$/,
  country: /^(country|nation|countryname)$/,
  tags: /^(tags?|labels?|segments?|category|categories)$/,
  timeZone: /^(timezone|tz)$/,
};
const normHeader = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** "Aarav Kumar Sharma" -> { firstName: 'Aarav', lastName: 'Kumar Sharma' } */
export function splitFullName(v) {
  const t = String(v || '').trim().replace(/\s+/g, ' ');
  if (!t || t.includes('@')) return { firstName: '', lastName: '' };
  const i = t.indexOf(' ');
  return i < 0 ? { firstName: t, lastName: '' } : { firstName: t.slice(0, i), lastName: t.slice(i + 1) };
}
export function guessMapping(headers) {
  const mapping = {};
  headers.forEach((h, i) => {
    const n = normHeader(h);
    for (const [field, re] of Object.entries(GUESS)) if (re.test(n) && !(field in mapping)) mapping[field] = i;
  });
  // a single full-name column is enough: it is split into first/last name on import
  if ('fullName' in mapping && 'firstName' in mapping) delete mapping.fullName;
  return mapping;
}

export const importPreview = asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Upload a .csv or .xlsx file');
  const { headers, data } = await readRows(req.file);
  res.json({ headers, sample: data.slice(0, 8), totalRows: data.length, suggestedMapping: guessMapping(headers), fields: FIELDS });
});

export const importContacts = asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Upload a .csv or .xlsx file');
  let mapping;
  try {
    mapping = JSON.parse(req.body.mapping || '{}');
  } catch {
    throw new HttpError(400, 'Invalid column mapping');
  }
  if (typeof mapping.email !== 'number') throw new HttpError(422, 'Map a column to Email');
  // consent gate: the user must confirm they have permission to email every address in the file
  if (String(req.body.consentConfirmed) !== 'true') throw new HttpError(422, 'You must confirm that these contacts have given consent to receive marketing email');

  const duplicateStrategy = req.body.duplicateStrategy === 'update' ? 'update' : 'skip';
  const defaultTz = isValidZone(req.body.defaultTimeZone) ? req.body.defaultTimeZone : '';
  const consentSource = (req.body.consentSource || `Imported from ${req.file.originalname}`).slice(0, 200);
  const listId = req.body.listId || null;
  if (listId && !(await ContactList.exists({ _id: listId, userId: req.user._id }))) throw new HttpError(404, 'List not found');

  const { headers, data } = await readRows(req.file);
  const customCols = Object.entries(mapping).filter(([k, v]) => k.startsWith('custom:') && typeof v === 'number');
  const userId = req.user._id;

  const suppressed = new Map((await Suppression.find({ userId }, { email: 1, reason: 1 }).lean()).map((s) => [s.email, s.reason]));
  const summary = { totalRows: data.length, created: 0, updated: 0, duplicates: 0, invalid: 0, suppressed: 0, invalidTimeZones: 0, errors: [] };
  const seen = new Set();

  for (let start = 0; start < data.length; start += 1000) {
    const chunk = data.slice(start, start + 1000);
    const parsed = [];
    chunk.forEach((row, idx) => {
      const rowNo = start + idx + 2;
      const email = String(row[mapping.email] ?? '').trim().toLowerCase();
      if (!isEmail(email)) {
        summary.invalid++;
        if (summary.errors.length < 50) summary.errors.push({ row: rowNo, email, reason: 'Invalid email address' });
        return;
      }
      if (seen.has(email)) {
        summary.duplicates++;
        if (summary.errors.length < 50) summary.errors.push({ row: rowNo, email, reason: 'Duplicate within file' });
        return;
      }
      seen.add(email);
      const get = (f) => (typeof mapping[f] === 'number' ? String(row[mapping[f]] ?? '').trim() : '');
      let tz = get('timeZone');
      if (tz && !isValidZone(tz)) {
        summary.invalidTimeZones++;
        tz = '';
      }
      const customFields = {};
      for (const [k, i] of customCols) if (row[i]) customFields[k.slice(7)] = String(row[i]).slice(0, 500);
      let firstName = get('firstName');
      let lastName = get('lastName');
      if (!firstName && !lastName && typeof mapping.fullName === 'number') ({ firstName, lastName } = splitFullName(get('fullName')));
      parsed.push({
        email,
        firstName: firstName.slice(0, 100),
        lastName: lastName.slice(0, 100),
        company: get('company').slice(0, 160),
        phone: get('phone').slice(0, 40),
        country: get('country').slice(0, 80),
        tags: get('tags').split(/[;,|]/).map((t) => t.trim()).filter(Boolean).slice(0, 50),
        timeZone: tz || defaultTz,
        customFields,
      });
    });

    const existingDocs = await Contact.find({ userId, email: { $in: parsed.map((p) => p.email) } }, { email: 1, firstName: 1, lastName: 1, company: 1, phone: 1, country: 1, timeZone: 1 }).lean();
    const existing = new Map(existingDocs.map((c) => [c.email, c._id]));
    const byEmail = new Map(existingDocs.map((c) => [c.email, c]));
    const ops = [];
    for (const p of parsed) {
      const sup = suppressed.get(p.email);
      if (sup) summary.suppressed++;
      if (existing.has(p.email)) {
        if (duplicateStrategy === 'skip') {
          summary.duplicates++;
          // "skip" never overwrites, but it does fill details the existing contact is still missing (e.g. names added to the sheet later)
          const ex = byEmail.get(p.email) || {};
          const fill = {};
          for (const k of ['firstName', 'lastName', 'company', 'phone', 'country', 'timeZone']) if (p[k] && !ex[k]) fill[k] = p[k];
          const upd = { ...(Object.keys(fill).length ? { $set: fill } : {}), ...(listId ? { $addToSet: { lists: listId } } : {}) };
          if (Object.keys(fill).length) summary.filled = (summary.filled || 0) + 1;
          if (Object.keys(upd).length) ops.push({ updateOne: { filter: { _id: existing.get(p.email) }, update: upd } });
          continue;
        }
        const set = {};
        for (const k of ['firstName', 'lastName', 'company', 'phone', 'country', 'timeZone']) if (p[k]) set[k] = p[k];
        for (const [k, v] of Object.entries(p.customFields)) set[`customFields.${k}`] = v;
        const upd = { ...(Object.keys(set).length ? { $set: set } : {}), $addToSet: { ...(p.tags.length ? { tags: { $each: p.tags } } : {}), ...(listId ? { lists: listId } : {}) } };
        if (!Object.keys(upd.$addToSet).length) delete upd.$addToSet;
        if (Object.keys(upd).length) ops.push({ updateOne: { filter: { _id: existing.get(p.email) }, update: upd } });
        summary.updated++;
      } else {
        ops.push({
          insertOne: {
            document: {
              userId, ...p, lists: listId ? [listId] : [],
              consentStatus: 'granted', consentSource, consentAt: new Date(), // consent confirmed by the importer, recorded for audit
              subscriptionStatus: sup ? (sup === 'hard_bounce' ? 'bounced' : sup === 'complaint' ? 'complained' : 'unsubscribed') : 'subscribed',
            },
          },
        });
        summary.created++;
      }
    }
    if (ops.length) await Contact.bulkWrite(ops, { ordered: false });
  }

  await logActivity(userId, 'consent.import', `Imported ${summary.created} new / ${summary.updated} updated contacts from "${req.file.originalname}" with consent confirmation (${consentSource})`, { meta: { file: req.file.originalname, ...summary, errors: undefined } });
  res.json({ summary, headers });
});

// ---------------------------------------------------------------- export
const csvCell = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const exportContacts = asyncHandler(async (req, res) => {
  const filter = buildFilter(req.user._id, req.query);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="contacts.csv"');
  res.write('First Name,Last Name,Email,Company,Phone,Country,Tags,Time Zone,Consent,Subscription,Created\n');
  for await (const c of Contact.find(filter).sort({ createdAt: -1 }).lean().cursor()) {
    res.write([c.firstName, c.lastName, c.email, c.company, c.phone, c.country, (c.tags || []).join(';'), c.timeZone, c.consentStatus, c.subscriptionStatus, c.createdAt?.toISOString()].map(csvCell).join(',') + '\n');
  }
  res.end();
});

export { csvCell };

// ---------------------------------------------------------------- import template (formatted Excel)
const TEMPLATE_ZONES = ['Asia/Kolkata', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu', 'Europe/London', 'Europe/Paris', 'Asia/Dubai', 'Asia/Singapore', 'Australia/Sydney', 'UTC'];

export const contactTemplate = asyncHandler(async (_req, res) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Contacts', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'First Name', key: 'firstName', width: 16 }, { header: 'Last Name', key: 'lastName', width: 16 },
    { header: 'Email', key: 'email', width: 32 }, { header: 'Company', key: 'company', width: 24 },
    { header: 'Phone', key: 'phone', width: 18, style: { numFmt: '@' } }, { header: 'Country', key: 'country', width: 18 },
    { header: 'Tags', key: 'tags', width: 20 }, { header: 'Time Zone', key: 'timeZone', width: 24 },
  ];
  ws.addRows([
    { firstName: 'Aarav', lastName: 'Sharma', email: 'aarav.sharma@example.com', company: 'Sharma Traders', phone: '+91 98765 43210', country: 'India', tags: 'client;vip', timeZone: 'Asia/Kolkata' },
    { firstName: 'John', lastName: 'Miller', email: 'john.miller@example.com', company: 'Miller & Co', phone: '+1 212 555 0100', country: 'United States', tags: 'lead', timeZone: 'America/New_York' },
    { firstName: 'Emily', lastName: 'Davis', email: 'emily.davis@example.com', company: 'Davis Travel', phone: '+1 310 555 0101', country: 'United States', tags: 'newsletter', timeZone: 'America/Los_Angeles' },
  ]);
  const head = ws.getRow(1);
  head.height = 22;
  head.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Calibri', size: 11 };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
    c.alignment = { vertical: 'middle', horizontal: 'left' };
  });
  ws.eachRow((row, n) => {
    if (n === 1) return;
    row.eachCell({ includeEmpty: true }, (c) => {
      c.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
      c.alignment = { vertical: 'middle' };
    });
  });
  ws.getColumn('phone').eachCell((c, n) => { if (n > 1) c.numFmt = '@'; });
  // pre-format 500 rows: phone as text, time zone dropdown
  for (let r = 2; r <= 501; r++) {
    ws.getCell(`E${r}`).numFmt = '@';
    ws.getCell(`H${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: ["'Time Zones'!$A$2:$A$15"], showErrorMessage: false };
  }
  ws.autoFilter = 'A1:H1';

  const tz = wb.addWorksheet('Time Zones');
  tz.columns = [{ header: 'Common time zones (any valid IANA name works)', key: 'z', width: 48 }];
  TEMPLATE_ZONES.forEach((z) => tz.addRow({ z }));
  tz.getRow(1).font = { bold: true };

  const help = wb.addWorksheet('Instructions');
  help.columns = [{ width: 110 }];
  ['How to use this template', '', '1. Fill the "Contacts" sheet. Keep the header row. Delete the 3 sample rows.', '2. Email is required. Everything else is optional.', '3. Tags: separate several with a semicolon, e.g. client;vip', '4. Time Zone: use IANA names like Asia/Kolkata or America/New_York (pick from the dropdown). Leave empty to use the campaign fallback.', '5. In MailConnect: Contacts → Import → upload this file. Columns are mapped automatically.', '6. Only import people who gave consent to receive marketing email. You confirm this during import.'].forEach((t) => help.addRow([t]));
  help.getRow(1).font = { bold: true, size: 13 };

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="mailconnect-contacts-template.xlsx"');
  await wb.xlsx.write(res);
  res.end();
});
