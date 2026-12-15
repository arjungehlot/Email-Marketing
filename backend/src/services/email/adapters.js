import fs from 'node:fs/promises';
import nodemailer from 'nodemailer';
import { SESClient, SendRawEmailCommand, GetSendQuotaCommand } from '@aws-sdk/client-ses';
import { env } from '../../config/env.js';
import { decrypt } from '../../utils/helpers.js';
import { explainSmtpError } from './smtpErrors.js';

/**
 * Provider adapters. Every adapter exposes:
 *   send({ from, to, replyTo, subject, html, text, headers, meta }) -> { messageId }
 *   verify() -> { ok, message }
 * Errors carry `.permanent = true` when retrying cannot help (bad address, auth failure, ...).
 */

const fail = (message, permanent = false, extra = {}) => Object.assign(new Error(message), { permanent, ...extra });
const fromHeader = (a) => (a.senderName ? `"${a.senderName.replace(/"/g, '')}" <${a.senderEmail}>` : a.senderEmail);

const toMailAttachments = (list) => (list?.length ? list.map((a) => ({ filename: a.filename, path: a.path, contentType: a.contentType })) : undefined);

class SmtpAdapter {
  constructor(account, secret) {
    this.account = account;
    this.transport = nodemailer.createTransport({
      host: account.host,
      port: account.port || 587,
      secure: !!account.secure,
      auth: account.username ? { user: account.username, pass: secret } : undefined,
      pool: true,
      maxConnections: 3,
      connectionTimeout: 15000,
      socketTimeout: 30000,
    });
  }
  async verify() {
    try {
      await this.transport.verify();
      const a = this.account;
      return { ok: true, stage: 'done', message: `Connected to ${a.host}:${a.port || 587} and signed in${a.username ? ` as ${a.username}` : ''}` };
    } catch (e) {
      return explainSmtpError(e, this.account);
    }
  }
  close() {
    this.transport.close();
  }
  async send({ to, replyTo, subject, html, text, headers, attachments }) {
    try {
      const info = await this.transport.sendMail({ from: fromHeader(this.account), to, replyTo: replyTo || this.account.replyTo || undefined, subject, html, text, headers, attachments: toMailAttachments(attachments) });
      return { messageId: info.messageId };
    } catch (e) {
      const code = e.responseCode || 0;
      throw fail(e.message, (code >= 500 && code < 600 && code !== 552) || e.code === 'EAUTH' || e.code === 'EENVELOPE');
    }
  }
}

class SendGridAdapter {
  constructor(account, secret) {
    this.account = account;
    this.key = secret;
  }
  headers() {
    return { Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' };
  }
  async verify() {
    try {
      const r = await fetch('https://api.sendgrid.com/v3/scopes', { headers: this.headers() });
      if (r.ok) return { ok: true, message: 'SendGrid API key is valid' };
      return { ok: false, message: `SendGrid rejected the API key (HTTP ${r.status})` };
    } catch (e) {
      return { ok: false, message: e.message };
    }
  }
  async send({ to, replyTo, subject, html, text, headers, meta, attachments }) {
    const files = await Promise.all((attachments || []).map(async (a) => ({ content: (await fs.readFile(a.path)).toString('base64'), filename: a.filename, type: a.contentType, disposition: 'attachment' })));
    const body = {
      personalizations: [{ to: [{ email: to }], custom_args: meta?.jobId ? { jobId: String(meta.jobId), campaignId: String(meta.campaignId || '') } : undefined }],
      from: { email: this.account.senderEmail, name: this.account.senderName || undefined },
      reply_to: (replyTo || this.account.replyTo) ? { email: replyTo || this.account.replyTo } : undefined,
      subject,
      content: [...(text ? [{ type: 'text/plain', value: text }] : []), { type: 'text/html', value: html }],
      headers,
      attachments: files.length ? files : undefined,
      // MailConnect does its own open/click tracking so links point at our API
      tracking_settings: { click_tracking: { enable: false }, open_tracking: { enable: false } },
    };
    let r;
    try {
      r = await fetch('https://api.sendgrid.com/v3/mail/send', { method: 'POST', headers: this.headers(), body: JSON.stringify(body) });
    } catch (e) {
      throw fail(e.message, false);
    }
    if (r.status === 202) return { messageId: r.headers.get('x-message-id') || undefined };
    const detail = await r.text().catch(() => '');
    throw fail(`SendGrid HTTP ${r.status}: ${detail.slice(0, 300)}`, r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408);
  }
}

class SesAdapter {
  constructor(account, secret) {
    this.account = account;
    this.client = new SESClient({
      region: account.region || 'us-east-1',
      credentials: account.username ? { accessKeyId: account.username, secretAccessKey: secret } : undefined,
    });
    // used only to build the RFC822 message (so custom headers such as List-Unsubscribe are preserved)
    this.builder = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
  }
  async verify() {
    try {
      const q = await this.client.send(new GetSendQuotaCommand({}));
      return { ok: true, message: `SES reachable. 24h quota: ${q.Max24HourSend}, sent: ${q.SentLast24Hours}` };
    } catch (e) {
      return { ok: false, message: e.message };
    }
  }
  async send({ to, replyTo, subject, html, text, headers, attachments }) {
    try {
      const built = await this.builder.sendMail({ from: fromHeader(this.account), to, replyTo: replyTo || this.account.replyTo || undefined, subject, html, text, headers, attachments: toMailAttachments(attachments) });
      const out = await this.client.send(new SendRawEmailCommand({ RawMessage: { Data: built.message } }));
      return { messageId: out.MessageId };
    } catch (e) {
      const permanent = ['MessageRejected', 'InvalidParameterValue', 'MailFromDomainNotVerifiedException', 'AccountSendingPausedException'].includes(e.name);
      throw fail(e.message, permanent);
    }
  }
}

/** Demo provider: NOTHING is delivered. Logs are flagged demo=true and the UI shows a DEMO badge. */
class DemoAdapter {
  constructor(account) {
    this.account = account;
    this.demo = true;
  }
  async verify() {
    return { ok: true, message: 'Demo provider - no real emails are delivered' };
  }
  async send() {
    return { messageId: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
  }
}

export function createAdapter(account, secretOverride) {
  const secret = secretOverride !== undefined ? secretOverride : decrypt(account.secretEnc);
  switch (account.provider) {
    case 'smtp':
      return new SmtpAdapter(account, secret);
    case 'sendgrid':
      return new SendGridAdapter(account, secret);
    case 'ses':
      return new SesAdapter(account, secret);
    case 'demo':
      if (!env.EMAIL_DEMO_MODE) throw fail('Demo provider is disabled (set EMAIL_DEMO_MODE=true)', true);
      return new DemoAdapter(account);
    default:
      throw fail(`Unsupported provider "${account.provider}"`, true);
  }
}
