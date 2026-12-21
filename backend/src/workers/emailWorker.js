import { resolveAttachments } from '../services/attachments/attachmentService.js';
import { pathToFileURL } from 'node:url';
import { Worker, DelayedError } from 'bullmq';
import cron from 'node-cron';
import { DateTime } from 'luxon';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { connectDB } from '../config/db.js';
import { createRedis, getRedis } from '../config/redis.js';
import { EMAIL_QUEUE, enqueueEmailJobs } from '../queues/emailQueue.js';
import { Campaign, Contact, EmailAccount, EmailJob, EmailLog, Suppression, User, logActivity } from '../models/index.js';
import { createAdapter } from '../services/email/adapters.js';
import { buildMessage } from '../services/email/renderService.js';
import { checkCompletion } from '../services/campaign/campaignService.js';
import { suppressEmail } from '../services/campaign/eventService.js';
import { countryForZone } from '../services/timezone/timezoneService.js';

const adapterCache = new Map(); // accountId -> { stamp, adapter, account }

async function getAdapter(accountId) {
  const acc = await EmailAccount.findById(accountId).select('+secretEnc');
  if (!acc) return null;
  const stamp = String(acc.updatedAt?.getTime());
  const hit = adapterCache.get(String(acc._id));
  if (hit && hit.stamp === stamp) return { account: acc, adapter: hit.adapter };
  const adapter = createAdapter(acc);
  adapterCache.set(String(acc._id), { stamp, adapter });
  return { account: acc, adapter };
}

const HARD_BOUNCE_RE = /user unknown|no such user|mailbox unavailable|invalid (e-?mail )?(address|recipient)|does not exist|recipient rejected|unknown user/i;

async function processJob(job, token) {
  const { emailJobId, seq } = job.data;

  // Atomic claim. Stale (old seq), cancelled, paused-to-pending or already-sent jobs simply don't match => idempotent.
  const ej = await EmailJob.findOneAndUpdate({ _id: emailJobId, seq, status: 'queued' }, { $set: { status: 'processing' }, $inc: { attempts: 1 } }, { new: true });
  if (!ej) return { skipped: 'stale' };

  const campaign = await Campaign.findById(ej.campaignId);
  if (!campaign || campaign.status === 'cancelled') {
    await EmailJob.updateOne({ _id: ej._id }, { $set: { status: 'cancelled' } });
    return { skipped: 'cancelled' };
  }
  if (campaign.status === 'paused') {
    await EmailJob.updateOne({ _id: ej._id }, { $set: { status: 'pending' } }); // resume() re-plans pending jobs
    return { skipped: 'paused' };
  }
  if (['scheduled', 'queued'].includes(campaign.status)) {
    const r = await Campaign.updateOne({ _id: campaign._id, status: { $in: ['scheduled', 'queued'] } }, { $set: { status: 'running', startedAt: new Date() } });
    if (r.modifiedCount) await logActivity(campaign.userId, 'campaign.running', `Campaign "${campaign.name}" started sending`, { entityType: 'Campaign', entityId: campaign._id });
  }

  const [contact, user] = await Promise.all([Contact.findById(ej.contactId), User.findById(ej.userId)]);

  // Compliance re-check at send time: consent, subscription and global suppression
  const suppressed = contact && (await Suppression.exists({ userId: ej.userId, email: ej.email }));
  if (!contact || !user || contact.subscriptionStatus !== 'subscribed' || contact.consentStatus !== 'granted' || suppressed) {
    await EmailJob.updateOne({ _id: ej._id }, { $set: { status: 'skipped', permanentFailure: true, lastError: 'Recipient is unsubscribed, suppressed or has no consent' } });
    await checkCompletion(campaign._id);
    return { skipped: 'suppressed' };
  }

  const resolved = await getAdapter(campaign.accountId).catch((e) => ({ error: e }));
  if (!resolved || resolved.error || !resolved.account.enabled) {
    await EmailJob.updateOne({ _id: ej._id }, { $set: { status: 'pending' } });
    const why = resolved?.error ? `could not be loaded (${String(resolved.error.message || resolved.error).slice(0, 120)})` : !resolved ? 'was not found (deleted?)' : 'is disabled';
    logger.warn({ campaignId: String(campaign._id), accountId: String(campaign.accountId), why }, 'Email account unavailable, pausing campaign');
    const r = await Campaign.updateOne({ _id: campaign._id, status: 'running' }, { $set: { status: 'paused', pausedAt: new Date(), failureReason: `Email account ${why}. Check Email Accounts, then resume.` } });
    if (r.modifiedCount) await logActivity(campaign.userId, 'campaign.paused', `Campaign "${campaign.name}" auto-paused: email account unavailable`, { entityType: 'Campaign', entityId: campaign._id });
    return { skipped: 'no-account' };
  }
  const { account, adapter } = resolved;

  // Provider daily quota (atomic counter in Redis)
  if (account.dailyLimit > 0) {
    const redis = getRedis();
    const key = `mailflow:quota:${account._id}:${DateTime.utc().toISODate()}`;
    const used = await redis.incr(key);
    if (used === 1) await redis.expire(key, 172800);
    if (used > account.dailyLimit) {
      await redis.decr(key);
      const next = DateTime.utc().plus({ days: 1 }).startOf('day').plus({ minutes: 1 });
      await EmailJob.updateOne({ _id: ej._id }, { $set: { status: 'queued', scheduledAtUTC: next.toJSDate() }, $inc: { attempts: -1 } });
      await job.moveToDelayed(next.toMillis(), token);
      throw new DelayedError();
    }
  }

  const msg = buildMessage({ campaign, contact, user, jobId: ej._id });
  const base = {
    userId: ej.userId, campaignId: ej.campaignId, jobId: ej._id, contactId: contact._id, recipient: ej.email, subject: msg.subject,
    timeZone: ej.timeZone, country: contact.country || countryForZone(ej.timeZone), listIds: contact.lists, provider: account.provider, accountId: account._id, demo: account.provider === 'demo',
  };

  try {
    const { messageId } = await adapter.send({ to: ej.email, subject: msg.subject, html: msg.html, text: msg.text, headers: msg.headers, attachments: await resolveAttachments(ej.userId, campaign.attachments), meta: { jobId: ej._id, campaignId: campaign._id } });
    const log = await EmailLog.findOneAndUpdate(
      { jobId: ej._id },
      { $set: { ...base, status: 'sent', sentAt: new Date(), providerMessageId: messageId, errorDetails: undefined }, $push: { events: { type: 'sent', at: new Date() } } },
      { upsert: true, new: true }
    );
    await EmailJob.updateOne({ _id: ej._id }, { $set: { status: 'sent', sentAt: new Date(), providerMessageId: messageId, logId: log._id, lastError: undefined } });
    await Campaign.updateOne({ _id: campaign._id }, { $inc: { 'statistics.sent': 1 } });
    await checkCompletion(campaign._id);
    return { sent: true };
  } catch (err) {
    if (account.dailyLimit > 0) await getRedis().decr(`mailflow:quota:${account._id}:${DateTime.utc().toISODate()}`).catch(() => {});
    const attempts = job.opts.attempts || 1;
    const final = err.permanent || job.attemptsMade + 1 >= attempts;
    if (!final) {
      await EmailJob.updateOne({ _id: ej._id }, { $set: { status: 'queued', lastError: err.message } });
      throw err; // BullMQ retries with exponential backoff
    }
    const hard = err.permanent && HARD_BOUNCE_RE.test(err.message);
    const log = await EmailLog.findOneAndUpdate(
      { jobId: ej._id },
      { $set: { ...base, status: 'failed', sentAt: new Date(), errorDetails: err.message.slice(0, 500) }, $push: { events: { type: 'failed', at: new Date(), meta: { message: err.message.slice(0, 300) } } } },
      { upsert: true, new: true }
    );
    await EmailJob.updateOne({ _id: ej._id }, { $set: { status: 'failed', permanentFailure: !!err.permanent, lastError: err.message.slice(0, 500), logId: log._id } });
    await Campaign.updateOne({ _id: campaign._id }, { $inc: { 'statistics.failed': 1 } });
    if (hard) await suppressEmail(ej.userId, ej.email, 'hard_bounce', { source: 'smtp rejection', campaignId: campaign._id });
    await checkCompletion(campaign._id);
    logger.warn({ jobId: String(ej._id), err: err.message }, 'Email failed');
    return { failed: true };
  }
}

/** Self-healing: recover jobs stuck in processing and overdue queued jobs whose queue entry was lost (e.g. Redis flush). */
async function reconcile() {
  const now = Date.now();
  const stuck = await EmailJob.updateMany({ status: 'processing', updatedAt: { $lt: new Date(now - 10 * 60_000) } }, { $set: { status: 'queued' } });
  const activeIds = (await Campaign.find({ status: { $in: ['queued', 'running', 'scheduled'] } }, { _id: 1 }).lean()).map((c) => c._id);
  if (!activeIds.length) return;
  const overdue = await EmailJob.find({ campaignId: { $in: activeIds }, status: 'queued', scheduledAtUTC: { $lt: new Date(now - 5 * 60_000) } }).limit(5000);
  if (overdue.length) {
    const bump = overdue.map((j) => ({ updateOne: { filter: { _id: j._id }, update: { $inc: { seq: 1 } } } }));
    await EmailJob.bulkWrite(bump);
    await enqueueEmailJobs(overdue.map((j) => ({ _id: j._id, seq: j.seq + 1, scheduledAtUTC: new Date() })));
    logger.info({ recovered: overdue.length, stuck: stuck.modifiedCount }, 'Reconciled overdue email jobs');
  }
}

export function startWorker() {
  const worker = new Worker(EMAIL_QUEUE, processJob, {
    connection: createRedis(),
    concurrency: env.WORKER_CONCURRENCY,
    limiter: { max: env.WORKER_RATE_PER_SECOND, duration: 1000 },
  });
  worker.on('failed', (job, err) => logger.debug({ job: job?.id, err: err.message }, 'job attempt failed'));
  let lastErr = 0;
  worker.on('error', (err) => {
    if (Date.now() - lastErr < 60_000) return; // Redis outages are already reported by the Redis client
    lastErr = Date.now();
    logger.error({ err: err.message }, 'worker error');
  });
  const task = cron.schedule('*/5 * * * *', () => reconcile().catch((e) => logger.error({ err: e.message }, 'reconcile failed')));
  logger.info({ concurrency: env.WORKER_CONCURRENCY, ratePerSec: env.WORKER_RATE_PER_SECOND }, 'Email worker started');
  return { worker, stop: async () => { task.stop(); await worker.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await connectDB();
  const w = startWorker();
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await w.stop(); process.exit(0); });
}
