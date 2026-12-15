import { Contact, EmailLog, logActivity } from '../models/index.js';
import { asyncHandler, verifySigned, safeEqual } from '../utils/helpers.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { applyEvent, suppressEmail } from '../services/campaign/eventService.js';

const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const OID = /^[a-f\d]{24}$/i;

export const trackOpen = asyncHandler(async (req, res) => {
  res.set({ 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, max-age=0', 'Content-Length': GIF.length });
  res.end(GIF);
  const id = req.params.jobId.replace(/\.gif$/, '');
  if (!OID.test(id)) return;
  EmailLog.findOne({ jobId: id }).then((log) => log && applyEvent(log, 'opened', { ua: (req.get('user-agent') || '').slice(0, 120) })).catch(() => {});
});

export const trackClick = asyncHandler(async (req, res) => {
  const { u, s } = req.query;
  let url;
  try {
    url = Buffer.from(String(u || ''), 'base64url').toString('utf8');
  } catch {
    return res.status(400).send('Bad link');
  }
  // signed => cannot be abused as an open redirect
  if (verifySigned(String(s || '')) !== `${req.params.jobId}|${url}` || !/^https?:\/\//i.test(url)) return res.status(400).send('Invalid or tampered link');
  res.redirect(302, url);
  if (OID.test(req.params.jobId)) EmailLog.findOne({ jobId: req.params.jobId }).then((log) => log && applyEvent(log, 'clicked', { url })).catch(() => {});
});

// ---------------------------------------------------------------- unsubscribe
const page = (title, body) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{font-family:Inter,Arial,sans-serif;background:#F8FAFC;color:#0F172A;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
.c{background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:32px;max-width:420px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.06)}
button{background:#2563EB;color:#fff;border:0;border-radius:8px;padding:10px 20px;font-size:15px;cursor:pointer}p{color:#64748B}</style></head><body><div class="c">${body}</div></body></html>`;

function parseToken(token) {
  const v = verifySigned(token);
  if (!v) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

export const unsubscribeGet = asyncHandler(async (req, res) => {
  const t = parseToken(req.params.token);
  if (!t) return res.status(400).send(page('Invalid link', '<h2>Invalid link</h2><p>This unsubscribe link is not valid.</p>'));
  // GET never unsubscribes by itself - mail scanners prefetch links. The person confirms with a POST.
  res.send(page('Unsubscribe', `<h2>Unsubscribe</h2><p>Click below to stop receiving marketing emails.</p><form method="POST" action="/u/${req.params.token}"><button type="submit">Unsubscribe me</button></form>`));
});

export const unsubscribePost = asyncHandler(async (req, res) => {
  const t = parseToken(req.params.token);
  if (!t) return res.status(400).send(page('Invalid link', '<h2>Invalid link</h2>'));
  if (t.c === 'test' || !OID.test(t.c)) return res.send(page('Test link', '<h2>Test message</h2><p>This was a test email, nothing was changed.</p>'));
  const contact = await Contact.findOne({ _id: t.c, userId: t.u });
  if (contact) {
    await suppressEmail(contact.userId, contact.email, 'unsubscribe', { source: 'unsubscribe link', campaignId: OID.test(t.k) ? t.k : undefined });
    await Contact.updateOne({ _id: contact._id }, { $set: { consentStatus: 'withdrawn' } });
    if (OID.test(t.k)) {
      const log = await EmailLog.findOne({ campaignId: t.k, contactId: contact._id });
      if (log) await applyEvent(log, 'unsubscribed');
    }
    await logActivity(contact.userId, 'consent.withdrawn', `${contact.email} unsubscribed`, { entityType: 'Contact', entityId: contact._id });
  }
  res.send(page('Unsubscribed', '<h2>You are unsubscribed</h2><p>You will no longer receive marketing emails from us.</p>'));
});

// ---------------------------------------------------------------- provider webhooks
const checkToken = (req) => safeEqual(String(req.query.token || ''), env.WEBHOOK_SECRET);

async function findLog({ jobId, messageId }) {
  if (jobId && OID.test(jobId)) {
    const l = await EmailLog.findOne({ jobId });
    if (l) return l;
  }
  if (messageId) return EmailLog.findOne({ providerMessageId: { $in: [messageId, messageId.split('.')[0]] } });
  return null;
}

export const sendgridWebhook = asyncHandler(async (req, res) => {
  if (!checkToken(req)) return res.status(401).json({ message: 'Invalid webhook token' });
  const events = Array.isArray(req.body) ? req.body : [];
  const map = { delivered: 'delivered', open: 'opened', click: 'clicked', bounce: 'bounced', blocked: 'bounced', dropped: 'bounced', spamreport: 'complained', unsubscribe: 'unsubscribed' };
  let handled = 0;
  for (const e of events) {
    const type = map[e.event];
    if (!type) continue;
    const log = await findLog({ jobId: e.jobId, messageId: e.sg_message_id });
    if (!log) continue;
    await applyEvent(log, type, { reason: e.reason, hard: e.event === 'bounce' && e.type !== 'blocked' });
    handled++;
  }
  res.json({ handled });
});

export const sesWebhook = asyncHandler(async (req, res) => {
  if (!checkToken(req)) return res.status(401).json({ message: 'Invalid webhook token' });
  let msg = req.body;
  if (typeof msg === 'string') {
    try {
      msg = JSON.parse(msg);
    } catch {
      return res.status(400).json({ message: 'Bad payload' });
    }
  }
  if (msg.Type === 'SubscriptionConfirmation' && msg.SubscribeURL) {
    // only confirm genuine AWS SNS endpoints
    let host = '';
    try {
      host = new URL(msg.SubscribeURL).hostname;
    } catch {
      /* ignore */
    }
    if (/^sns\.[a-z0-9-]+\.amazonaws\.com$/.test(host)) await fetch(msg.SubscribeURL).catch((e) => logger.warn({ err: e.message }, 'SNS confirm failed'));
    return res.json({ confirmed: true });
  }
  if (msg.Type !== 'Notification') return res.json({ ignored: true });
  let note;
  try {
    note = JSON.parse(msg.Message);
  } catch {
    return res.json({ ignored: true });
  }
  const log = await findLog({ messageId: note.mail?.messageId });
  if (!log) return res.json({ handled: 0 });
  const kind = note.notificationType || note.eventType;
  if (kind === 'Delivery') await applyEvent(log, 'delivered');
  else if (kind === 'Bounce') await applyEvent(log, 'bounced', { reason: note.bounce?.bouncedRecipients?.[0]?.diagnosticCode, hard: note.bounce?.bounceType === 'Permanent' });
  else if (kind === 'Complaint') await applyEvent(log, 'complained');
  res.json({ handled: 1 });
});

