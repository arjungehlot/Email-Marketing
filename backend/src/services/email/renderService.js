import { env } from '../../config/env.js';
import { signValue } from '../../utils/helpers.js';

const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function variablesFor(contact, extra = {}) {
  const custom = contact.customFields instanceof Map ? Object.fromEntries(contact.customFields) : contact.customFields || {};
  return {
    firstName: contact.firstName || '',
    lastName: contact.lastName || '',
    email: contact.email || '',
    companyName: contact.company || '',
    company: contact.company || '',
    phone: contact.phone || '',
    ...custom,
    ...extra,
  };
}

/** Replace {{variable}} placeholders. Use {{firstName|there}} to give a fallback when the value is empty.
 *  HTML mode escapes values, so contact data can't inject markup. */
export function renderVars(template, vars, { html = false } = {}) {
  return String(template || '').replace(/\{\{\s*([\w.]+)\s*(?:\|\s*([^{}]*?)\s*)?\}\}/g, (_m, key, fallback) => {
    const raw = vars[key];
    const v = raw === undefined || raw === null || String(raw).trim() === '' ? (fallback ?? '') : raw;
    return html ? escapeHtml(v) : String(v);
  });
}

const stripHtml = (h) =>
  h
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<br\s*\/?>|<\/(p|div|tr|h\d|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

export const unsubscribeToken = ({ userId, contactId, campaignId }) => signValue(JSON.stringify({ u: String(userId), c: String(contactId), k: campaignId ? String(campaignId) : '' }));
export const unsubscribeUrl = (t) => `${env.PUBLIC_API_URL}/u/${t}`;

function rewriteLinks(html, jobId) {
  return html.replace(/href="(https?:\/\/[^"]+)"/gi, (m, url) => {
    if (url.startsWith(env.PUBLIC_API_URL + '/u/')) return m; // never wrap unsubscribe links
    const sig = signValue(`${jobId}|${url}`);
    return `href="${env.PUBLIC_API_URL}/t/c/${jobId}?u=${encodeURIComponent(Buffer.from(url).toString('base64url'))}&s=${encodeURIComponent(sig)}"`;
  });
}

/**
 * Build the final message for one recipient: variables, compliance footer (physical address +
 * unsubscribe), optional open pixel / click tracking and RFC 8058 one-click unsubscribe headers.
 */
export function buildMessage({ campaign, contact, user, jobId, forTest = false }) {
  const vars = variablesFor(contact);
  const token = unsubscribeToken({ userId: user._id, contactId: contact._id || 'test', campaignId: campaign?._id });
  const unsub = unsubscribeUrl(token);
  const settings = user.settings || {};

  let html = renderVars(campaign.htmlBody, vars, { html: true });
  const plain = html.includes('<!--mf-plain-->');
  const address = [settings.companyName, settings.companyAddress].filter(Boolean).join(' · ');
  const footer = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px"><tr><td align="${plain ? 'left' : 'center'}" style="font:12px/1.5 Arial,sans-serif;color:#64748B;padding:${plain ? '16px 0' : '16px'}">${address ? escapeHtml(address) + '<br>' : ''}You are receiving this email because you opted in. <a href="${unsub}" style="color:#64748B">Unsubscribe</a></td></tr></table>`;
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${footer}</body>`) : html + footer;

  if (!forTest && jobId) {
    if (settings.trackClicks !== false) html = rewriteLinks(html, jobId);
    if (settings.trackOpens !== false) {
      const pixel = `<img src="${env.PUBLIC_API_URL}/t/o/${jobId}.gif" width="1" height="1" alt="" style="display:none">`;
      html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${pixel}</body>`) : html + pixel;
    }
  }

  const textSource = campaign.textBody ? renderVars(campaign.textBody, vars) : stripHtml(renderVars(campaign.htmlBody, vars, { html: true }));
  const text = `${textSource}\n\n${address ? address + '\n' : ''}Unsubscribe: ${unsub}`;

  return {
    subject: (forTest ? '[TEST] ' : '') + renderVars(campaign.subject, vars),
    html,
    text,
    headers: {
      'List-Unsubscribe': `<${unsub}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}
