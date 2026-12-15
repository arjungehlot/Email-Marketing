import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { HttpError } from '../../utils/helpers.js';

export const UPLOAD_ROOT = path.resolve(env.UPLOAD_DIR);
export const MAX_FILE_BYTES = env.MAX_ATTACHMENT_MB * 1024 * 1024;
export const MAX_TOTAL_BYTES = 8 * 1024 * 1024; // keeps the base64-encoded email under SES' 10 MB limit
export const MAX_FILES = 10;

// Executables / scripts are rejected: mail providers block them and they hurt deliverability.
const BLOCKED = new Set(['exe', 'bat', 'cmd', 'com', 'scr', 'msi', 'js', 'jse', 'vbs', 'vbe', 'wsf', 'wsh', 'ps1', 'jar', 'dll', 'lnk', 'reg', 'hta', 'cpl', 'apk', 'app', 'sh', 'iso']);

const MIME = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  txt: 'text/plain', csv: 'text/csv', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip', mp3: 'audio/mpeg', mp4: 'video/mp4', ics: 'text/calendar', svg: 'image/svg+xml',
};
export const INLINE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const STORED_RE = /^[a-f0-9]{32}(\.[a-z0-9]{1,8})?$/;

export const mimeFor = (name) => MIME[path.extname(name).slice(1).toLowerCase()] || 'application/octet-stream';
export const userDir = (userId) => path.join(UPLOAD_ROOT, String(userId));
export function filePath(userId, storedName) {
  if (!STORED_RE.test(String(storedName))) throw new HttpError(400, 'Invalid attachment id');
  return path.join(userDir(userId), storedName);
}

function sanitizeName(n) {
  n = path.basename(String(n || 'file').replace(/\\/g, '/')).replace(/[\u0000-\u001f<>:"|?*]/g, '').trim();
  return (n || 'file').slice(0, 120);
}
// multer reports uploaded names as latin1; decode to UTF-8 so non-English names survive
const cleanName = (original) => sanitizeName(Buffer.from(String(original || 'file'), 'latin1').toString('utf8'));

export async function saveUpload(userId, file) {
  const filename = cleanName(file.originalname);
  const ext = path.extname(filename).slice(1).toLowerCase();
  if (BLOCKED.has(ext)) throw new HttpError(422, `".${ext}" files cannot be attached (mail providers block them). Zip it or share a link instead.`);
  if (!file.size) throw new HttpError(422, 'The file is empty');
  const storedName = crypto.randomBytes(16).toString('hex') + (/^[a-z0-9]{1,8}$/.test(ext) ? `.${ext}` : '');
  await fs.mkdir(userDir(userId), { recursive: true });
  await fs.writeFile(filePath(userId, storedName), file.buffer, { flag: 'wx' });
  return { filename, storedName, mimeType: mimeFor(filename), size: file.size };
}

/** Validates attachment references sent by the client (never trusts size/name/path) and rebuilds them from disk. */
export async function cleanAttachmentRefs(userId, list) {
  if (!Array.isArray(list) || !list.length) return [];
  if (list.length > MAX_FILES) throw new HttpError(422, `You can attach up to ${MAX_FILES} files`);
  const out = [];
  let total = 0;
  for (const a of list) {
    let st;
    try {
      st = await fs.stat(filePath(userId, a?.storedName));
    } catch {
      throw new HttpError(422, `Attachment "${a?.filename || 'file'}" was not found - please upload it again`);
    }
    total += st.size;
    const filename = sanitizeName(a.filename || a.storedName);
    out.push({ filename, storedName: a.storedName, mimeType: mimeFor(filename), size: st.size });
  }
  if (total > MAX_TOTAL_BYTES) throw new HttpError(422, `Attachments are too large (${(total / 1048576).toFixed(1)} MB). Keep the total under ${MAX_TOTAL_BYTES / 1048576} MB.`);
  return out;
}

/** For the adapters: [{ filename, path, contentType }]. A missing file fails the send permanently instead of silently dropping it. */
export async function resolveAttachments(userId, list) {
  const out = [];
  for (const a of list || []) {
    const p = filePath(userId, a.storedName);
    try {
      await fs.access(p);
    } catch {
      throw Object.assign(new Error(`Attachment file missing on server: ${a.filename}`), { permanent: true });
    }
    out.push({ filename: a.filename, path: p, contentType: a.mimeType || mimeFor(a.filename) });
  }
  return out;
}
