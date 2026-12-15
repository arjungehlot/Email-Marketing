import crypto from 'node:crypto';
import { env } from '../config/env.js';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function parsePagination(query, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export const pageMeta = (page, limit, total) => ({ page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });

export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function parseSort(query, allowed, fallback = { createdAt: -1 }) {
  if (!query.sort || !allowed.includes(query.sort)) return fallback;
  return { [query.sort]: query.order === 'asc' ? 1 : -1 };
}

export function dateRangeFilter(query, field = 'createdAt') {
  const f = {};
  if (query.from) {
    const d = new Date(query.from);
    if (!isNaN(d)) f.$gte = d;
  }
  if (query.to) {
    const d = new Date(query.to);
    if (!isNaN(d)) {
      if (String(query.to).length <= 10) d.setUTCHours(23, 59, 59, 999);
      f.$lte = d;
    }
  }
  return Object.keys(f).length ? { [field]: f } : {};
}

// ---------- AES-256-GCM credential encryption ----------
const key = () => Buffer.from(env.ENCRYPTION_KEY, 'hex');

export function encrypt(plain) {
  if (plain == null || plain === '') return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, enc].map((b) => b.toString('base64')).join('.');
}

export function decrypt(payload) {
  if (!payload) return '';
  const [iv, tag, enc] = payload.split('.').map((p) => Buffer.from(p, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

// ---------- signed links (unsubscribe + click tracking) ----------
const b64u = (b) => Buffer.from(b).toString('base64url');
const hmac = (data) => crypto.createHmac('sha256', env.LINK_SIGNING_SECRET).update(data).digest('base64url');

export const signValue = (value) => `${b64u(value)}.${hmac(value)}`;
export function verifySigned(token) {
  if (!token || !token.includes('.')) return null;
  const [p, sig] = token.split('.');
  let value;
  try {
    value = Buffer.from(p, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  const expected = hmac(value);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return value;
}

export const safeEqual = (a = '', b = '') => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export const EMAIL_RE = /^[^\s@<>()[\]\\,;:]+@[^\s@<>()[\]\\,;:]+\.[A-Za-z]{2,}$/;
export const isEmail = (s) => typeof s === 'string' && s.length <= 254 && EMAIL_RE.test(s.trim());
