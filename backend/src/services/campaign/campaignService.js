import { DateTime } from 'luxon';
import { Campaign, Contact, EmailJob, EmailAccount, EmailLog, Suppression, logActivity } from '../../models/index.js';
import { HttpError } from '../../utils/helpers.js';
import { env } from '../../config/env.js';
import { isValidZone, resolveLocal, abbreviationFor } from '../timezone/timezoneService.js';
import { computeSchedule } from '../scheduler/scheduleCalculator.js';
import { enqueueEmailJobs, assertQueueReady } from '../../queues/emailQueue.js';

const ACTIVE = ['scheduled', 'queued', 'running'];
const WALL = "yyyy-MM-dd'T'HH:mm";

// ---------------------------------------------------------------- recipients
export function recipientFilter(userId, c) {
  const f = {
    userId,
    subscriptionStatus: 'subscribed', // excludes unsubscribed / bounced / complained
    consentStatus: 'granted', // never mail contacts without recorded consent
  };
  const lists = c.recipientLists || [];
  if (lists.length) f.lists = { $in: lists };
  const and = [];
  if (c.filters?.tags?.length) and.push({ tags: { $in: c.filters.tags } });
  if (c.filters?.excludeTags?.length) and.push({ tags: { $nin: c.filters.excludeTags } });
  if (c.filters?.timeZones?.length) and.push({ timeZone: { $in: c.filters.timeZones } });
  if (and.length) f.$and = and;
  return f;
}

/**
 * Pure rules applied to the eligible contacts: unique emails (first one wins), optional
 * "already emailed" skip, then the optional "first N" limit. Order is preserved, so the
 * next campaign with the skip option picks up exactly where the previous one stopped.
 */
export function applyRecipientRules(contacts, emailed, c) {
  const seen = new Set();
  const base = [];
  for (const ct of contacts) {
    const e = String(ct.email || '').trim().toLowerCase();
    if (!e || seen.has(e)) continue;
    seen.add(e);
    base.push(ct);
  }
  const skip = c.skipPreviouslyEmailed && emailed ? base.filter((ct) => !emailed.has(String(ct.email).trim().toLowerCase())) : base;
  const alreadyEmailed = base.length - skip.length;
  const n = Number(c.recipientLimit) || 0;
  const list = n > 0 ? skip.slice(0, n) : skip;
  return { list, baseCount: base.length, alreadyEmailed };
}

/** Addresses that already received (or were attempted without failing) a mail from this user. */
async function emailedAddresses(userId, emails) {
  const out = new Set();
  for (let i = 0; i < emails.length; i += 2000) {
    const part = emails.slice(i, i + 2000);
    (await EmailLog.distinct('recipient', { userId, recipient: { $in: part }, status: { $ne: 'failed' } })).forEach((e) => out.add(String(e).toLowerCase()));
  }
  return out;
}

/** Eligible contacts after consent, subscription and global-suppression checks, de-duplicated, skip and limit rules applied. */
export async function resolveRecipients(userId, c, { stats = false } = {}) {
  const empty = { list: [], baseCount: 0, alreadyEmailed: 0 };
  if (!(c.recipientLists || []).length) return stats ? empty : [];
  const suppressed = new Set((await Suppression.find({ userId }, { email: 1 }).lean()).map((s) => s.email));
  const all = [];
  const cursor = Contact.find(recipientFilter(userId, c), { email: 1, timeZone: 1 }).sort({ _id: 1 }).lean().cursor();
  for await (const ct of cursor) if (!suppressed.has(ct.email)) all.push(ct);
  const emailed = c.skipPreviouslyEmailed ? await emailedAddresses(userId, all.map((x) => String(x.email).toLowerCase())) : null;
  const r = applyRecipientRules(all, emailed, c);
  return stats ? r : r.list;
}

// ---------------------------------------------------------------- planning
const tzOf = (ct, fallback) => (isValidZone(ct.timeZone) ? ct.timeZone : fallback);

/**
 * Turn a campaign configuration + recipients into per-recipient UTC send instants.
 * - campaign_timezone: one group, start = wall-clock start in campaignTimeZone.
 * - recipient_timezone: one group per recipient tz, start = localSendTime on the start date in THAT tz.
 */
export function planSchedule(c, contacts, { now = new Date(), fromNow = false } = {}) {
  const fallback = isValidZone(c.campaignTimeZone) ? c.campaignTimeZone : 'UTC';
  const recipientMode = c.schedulingMode === 'recipient_timezone';
  const notes = [];
  const groups = new Map();
  for (const ct of contacts) {
    const tz = recipientMode ? tzOf(ct, fallback) : fallback;
    if (!groups.has(tz)) groups.set(tz, []);
    groups.get(tz).push(ct);
  }

  const assignments = [];
  const summary = [];
  for (const [tz, list] of groups) {
    let startUTC;
    if (c.sendMode === 'now' || fromNow) {
      startUTC = now;
    } else {
      const date = (c.startDateTime || '').slice(0, 10);
      const time = recipientMode ? c.localSendTime || (c.startDateTime || '').slice(11, 16) : (c.startDateTime || '').slice(11, 16);
      let r = resolveLocal(date, time, tz);
      if (!r.valid) throw new HttpError(422, r.message);
      if (r.status !== 'ok') notes.push(`${tz}: ${r.message}`);
      let d = DateTime.fromISO(date, { zone: tz });
      let rolled = 0;
      while (recipientMode && r.utc < now && rolled < 400) {
        d = d.plus({ days: 1 });
        r = resolveLocal(d.toISODate(), time, tz);
        rolled++;
      }
      if (rolled) notes.push(`${tz}: ${time} on the start date had already passed locally, so ${list.length} recipient(s) are scheduled for ${d.toISODate()}.`);
      startUTC = r.utc;
    }
    const times = computeSchedule({
      count: list.length,
      startUTC,
      timeZone: tz,
      batchSize: c.batchSize,
      intervalMinutes: c.batchIntervalMinutes,
      dailyLimit: c.dailyLimit,
      allowedDays: c.allowedDays,
      allowedStart: c.allowedStartTime,
      allowedEnd: c.allowedEndTime,
    });
    list.forEach((ct, i) => assignments.push({ contact: ct, timeZone: tz, at: times[i] }));
    const first = times[0];
    const last = times[times.length - 1];
    summary.push({
      timeZone: tz,
      abbreviation: abbreviationFor(tz, first.getTime()),
      count: list.length,
      firstSendUTC: first.toISOString(),
      lastSendUTC: last.toISOString(),
      firstSendLocal: DateTime.fromJSDate(first, { zone: tz }).toFormat(WALL),
      lastSendLocal: DateTime.fromJSDate(last, { zone: tz }).toFormat(WALL),
    });
  }
  const all = assignments.map((a) => a.at.getTime());
  return {
    assignments,
    notes,
    groups: summary.sort((a, b) => b.count - a.count),
    startUTC: all.length ? new Date(Math.min(...all)) : null,
    estimatedCompletionUTC: all.length ? new Date(Math.max(...all)) : null,
  };
}

// ---------------------------------------------------------------- validation
/** The Demo provider delivers nothing and is unusable unless EMAIL_DEMO_MODE=true, so it is never picked in that case. */
export const accountUsable = (a) => !!a && a.enabled && (a.provider !== 'demo' || env.EMAIL_DEMO_MODE);

export async function pickAccount(userId, accountId) {
  let acc = null;
  if (accountId) acc = await EmailAccount.findOne({ _id: accountId, userId });
  if (acc && acc.provider === 'demo' && !env.EMAIL_DEMO_MODE) acc = null; // fall through to a real account
  const real = env.EMAIL_DEMO_MODE ? {} : { provider: { $ne: 'demo' } };
  if (!acc) acc = await EmailAccount.findOne({ userId, enabled: true, isDefault: true, ...real });
  if (!acc) acc = await EmailAccount.findOne({ userId, enabled: true, ...real }).sort({ createdAt: -1 });
  return acc;
}

function validateConfig(c, mode) {
  if (!c.subject?.trim()) throw new HttpError(422, 'Subject is required');
  if (!c.htmlBody?.trim()) throw new HttpError(422, 'Email content is empty - choose a template or write content');
  if (!isValidZone(c.campaignTimeZone)) throw new HttpError(422, `Invalid campaign time zone "${c.campaignTimeZone}"`);
  if (!c.allowedDays?.length) throw new HttpError(422, 'Select at least one allowed sending weekday');
  if ((c.allowedStartTime || '00:00') >= (c.allowedEndTime || '23:59')) throw new HttpError(422, 'Allowed start time must be before the allowed end time');
  if (mode === 'schedule') {
    const date = (c.startDateTime || '').slice(0, 10);
    const time = c.schedulingMode === 'recipient_timezone' ? c.localSendTime : (c.startDateTime || '').slice(11, 16);
    const r = resolveLocal(date, time, c.campaignTimeZone);
    if (!r.valid) throw new HttpError(422, r.message);
    if (c.schedulingMode !== 'recipient_timezone' && r.utc.getTime() < Date.now() - 60_000) {
      throw new HttpError(422, `The start time (${date} ${time} ${c.campaignTimeZone}) is in the past. Pick a future time or choose "Send immediately".`);
    }
  }
}

/** Live preview used by the wizard's review step. */
export async function previewCampaign(userId, c) {
  validateConfigLoose(c);
  const contacts = await resolveRecipients(userId, c);
  if (!contacts.length) return { recipientCount: 0, groups: [], notes: [], startUTC: null, estimatedCompletionUTC: null };
  const plan = planSchedule({ ...c, sendMode: c.sendMode || 'scheduled' }, contacts);
  return { recipientCount: contacts.length, groups: plan.groups, notes: plan.notes, startUTC: plan.startUTC, estimatedCompletionUTC: plan.estimatedCompletionUTC };
}
function validateConfigLoose(c) {
  if (!isValidZone(c.campaignTimeZone)) throw new HttpError(422, `Invalid campaign time zone "${c.campaignTimeZone}"`);
  if (c.sendMode !== 'now') {
    const date = (c.startDateTime || '').slice(0, 10);
    const time = c.schedulingMode === 'recipient_timezone' ? c.localSendTime : (c.startDateTime || '').slice(11, 16);
    const r = resolveLocal(date, time, c.campaignTimeZone);
    if (!r.valid) throw new HttpError(422, r.message);
  }
}

// ---------------------------------------------------------------- launch
async function createJobs(campaign, assignments, run, status = 'queued') {
  const docs = assignments.map((a) => ({
    userId: campaign.userId,
    campaignId: campaign._id,
    contactId: a.contact._id,
    email: a.contact.email,
    run,
    idempotencyKey: `${campaign._id}:${a.contact._id}:${run}`,
    timeZone: a.timeZone,
    scheduledAtUTC: a.at,
    status,
    seq: 1,
  }));
  const created = [];
  for (let i = 0; i < docs.length; i += 1000) {
    try {
      created.push(...(await EmailJob.insertMany(docs.slice(i, i + 1000), { ordered: false })));
    } catch (e) {
      // duplicate-key errors (double launch) are ignored - idempotency; anything else bubbles up
      if (e.code !== 11000 && !e.writeErrors) throw e;
      created.push(...(e.insertedDocs || []));
    }
  }
  return created;
}

export async function launchCampaign(campaign, user, mode) {
  await assertQueueReady();
  if (campaign.status !== 'draft') throw new HttpError(409, `Only draft campaigns can be launched (current status: ${campaign.status})`);
  const account = await pickAccount(user._id, campaign.accountId);
  if (!account) throw new HttpError(422, 'Add and enable an email account first (Configuration → Email Accounts)');
  if (!account.enabled) throw new HttpError(422, `Email account "${account.name}" is disabled`);
  if (account.provider !== 'demo' && !user.settings?.companyAddress?.trim()) {
    throw new HttpError(422, 'A physical mailing address is required in the footer of marketing emails (CAN-SPAM). Add it in Settings → General.');
  }

  campaign.sendMode = mode === 'now' ? 'now' : 'scheduled';
  campaign.recipientLocalTime = campaign.schedulingMode === 'recipient_timezone';
  if (mode === 'now') campaign.startDateTime = DateTime.now().setZone(campaign.campaignTimeZone).toFormat(WALL);
  validateConfig(campaign, mode === 'now' ? 'now' : 'schedule');

  const contacts = await resolveRecipients(user._id, campaign);
  if (!contacts.length) throw new HttpError(422, 'No eligible recipients: contacts must be in the selected lists, subscribed, have recorded consent and not be suppressed');

  const plan = planSchedule(campaign, contacts);
  const jobs = await createJobs(campaign, plan.assignments, 0);
  await enqueueEmailJobs(jobs);

  campaign.accountId = account._id;
  campaign.startAtUTC = plan.startUTC;
  campaign.estimatedCompletionUTC = plan.estimatedCompletionUTC;
  campaign.scheduleNotes = plan.notes;
  campaign.statistics.total = jobs.length;
  campaign.status = plan.startUTC.getTime() <= Date.now() + 60_000 ? 'queued' : 'scheduled';
  await campaign.save();
  await logActivity(user._id, mode === 'now' ? 'campaign.started' : 'campaign.scheduled', `Campaign "${campaign.name}" ${mode === 'now' ? 'started' : 'scheduled'} for ${jobs.length} recipients`, { entityType: 'Campaign', entityId: campaign._id });
  return campaign;
}

// ---------------------------------------------------------------- pause / resume / cancel / retry
export async function pauseCampaign(campaign) {
  if (!ACTIVE.includes(campaign.status)) throw new HttpError(409, `Cannot pause a ${campaign.status} campaign`);
  campaign.status = 'paused';
  campaign.pausedAt = new Date();
  await campaign.save();
  await logActivity(campaign.userId, 'campaign.paused', `Campaign "${campaign.name}" paused`, { entityType: 'Campaign', entityId: campaign._id });
  return campaign;
}

/** Re-plans the given jobs from "now" (windows / batches still applied), bumps seq and re-enqueues them. */
async function rescheduleJobs(campaign, jobFilter) {
  const jobs = await EmailJob.find({ campaignId: campaign._id, ...jobFilter }).sort({ scheduledAtUTC: 1, _id: 1 });
  if (!jobs.length) return 0;
  const byTz = new Map();
  for (const j of jobs) {
    if (!byTz.has(j.timeZone)) byTz.set(j.timeZone, []);
    byTz.get(j.timeZone).push(j);
  }
  const now = new Date();
  const ops = [];
  const toQueue = [];
  let latest = campaign.estimatedCompletionUTC || now;
  for (const [tz, list] of byTz) {
    const times = computeSchedule({
      count: list.length, startUTC: now, timeZone: tz,
      batchSize: campaign.batchSize, intervalMinutes: campaign.batchIntervalMinutes, dailyLimit: campaign.dailyLimit,
      allowedDays: campaign.allowedDays, allowedStart: campaign.allowedStartTime, allowedEnd: campaign.allowedEndTime,
    });
    list.forEach((j, i) => {
      const seq = (j.seq || 0) + 1;
      ops.push({ updateOne: { filter: { _id: j._id }, update: { $set: { scheduledAtUTC: times[i], seq, status: 'queued', lastError: undefined, attempts: 0 } } } });
      toQueue.push({ _id: j._id, seq, scheduledAtUTC: times[i] });
      if (times[i] > latest) latest = times[i];
    });
  }
  for (let i = 0; i < ops.length; i += 1000) await EmailJob.bulkWrite(ops.slice(i, i + 1000));
  await enqueueEmailJobs(toQueue);
  campaign.estimatedCompletionUTC = latest;
  return toQueue.length;
}

export async function resumeCampaign(campaign) {
  await assertQueueReady();
  if (campaign.status !== 'paused') throw new HttpError(409, 'Only paused campaigns can be resumed');
  // if the account chosen at launch is unusable now (deleted, disabled, demo), switch to a working one
  const cur = campaign.accountId ? await EmailAccount.findOne({ _id: campaign.accountId, userId: campaign.userId }) : null;
  if (!accountUsable(cur)) {
    const next = await pickAccount(campaign.userId, null);
    if (!next) throw new HttpError(422, 'No usable email account. Connect one in Settings → Email connection (SMTP), then resume.');
    campaign.accountId = next._id;
  }
  // jobs that fired during the pause (status pending) or are overdue are re-planned from now; future jobs keep their slot
  await rescheduleJobs(campaign, { run: campaign.run, $or: [{ status: 'pending' }, { status: 'queued', scheduledAtUTC: { $lte: new Date() } }] });
  campaign.status = campaign.startedAt ? 'running' : 'queued';
  campaign.pausedAt = undefined;
  await campaign.save();
  await logActivity(campaign.userId, 'campaign.resumed', `Campaign "${campaign.name}" resumed`, { entityType: 'Campaign', entityId: campaign._id });
  await checkCompletion(campaign._id);
  return campaign;
}

export async function cancelCampaign(campaign) {
  if (![...ACTIVE, 'paused'].includes(campaign.status)) throw new HttpError(409, `Cannot cancel a ${campaign.status} campaign`);
  await EmailJob.updateMany({ campaignId: campaign._id, status: { $in: ['pending', 'queued'] } }, { $set: { status: 'cancelled' } });
  campaign.status = 'cancelled';
  campaign.completedAt = new Date();
  await campaign.save();
  await logActivity(campaign.userId, 'campaign.cancelled', `Campaign "${campaign.name}" cancelled`, { entityType: 'Campaign', entityId: campaign._id });
  return campaign;
}

/** Retry failed jobs that are not permanent failures (bad address etc. are never retried). */
export async function retryFailed(campaign, jobIds) {
  await assertQueueReady();
  if (['draft', 'cancelled'].includes(campaign.status)) throw new HttpError(409, `Cannot retry in a ${campaign.status} campaign`);
  const filter = { run: { $gte: 0 }, status: 'failed', permanentFailure: { $ne: true } };
  if (jobIds?.length) filter._id = { $in: jobIds };
  const failedJobs = await EmailJob.find({ campaignId: campaign._id, ...filter }, { _id: 1 }).lean();
  if (!failedJobs.length) return { retried: 0 };
  const n = await rescheduleJobs(campaign, { _id: { $in: failedJobs.map((j) => j._id) } });
  campaign.statistics.failed = Math.max(0, (campaign.statistics.failed || 0) - n);
  if (['completed', 'failed'].includes(campaign.status)) {
    campaign.status = 'queued';
    campaign.completedAt = undefined;
  }
  await campaign.save();
  await logActivity(campaign.userId, 'campaign.retry', `Retrying ${n} failed email(s) in "${campaign.name}"`, { entityType: 'Campaign', entityId: campaign._id });
  return { retried: n };
}

// ---------------------------------------------------------------- completion / repeat
export async function checkCompletion(campaignId) {
  const c = await Campaign.findById(campaignId);
  if (!c || !ACTIVE.includes(c.status)) return;
  const remaining = await EmailJob.countDocuments({ campaignId, run: c.run, status: { $in: ['pending', 'queued', 'processing'] } });
  if (remaining > 0) return;

  if (c.repeat?.enabled && c.run < (c.repeat.times || 0)) {
    await startNextRun(c);
    return;
  }
  const total = await EmailJob.countDocuments({ campaignId });
  const failed = await EmailJob.countDocuments({ campaignId, status: 'failed' });
  const won = await Campaign.findOneAndUpdate(
    { _id: campaignId, status: { $in: ACTIVE } },
    { $set: { status: total > 0 && failed === total ? 'failed' : 'completed', completedAt: new Date(), ...(total > 0 && failed === total ? { failureReason: 'Every email failed' } : {}) } },
    { new: true }
  );
  if (won) await logActivity(c.userId, won.status === 'completed' ? 'campaign.completed' : 'campaign.failed', `Campaign "${c.name}" ${won.status}`, { entityType: 'Campaign', entityId: c._id });
}

async function startNextRun(c) {
  const nextRun = c.run + 1;
  const base = DateTime.fromISO(c.startDateTime.slice(0, 10), { zone: c.campaignTimeZone }).plus({ days: (c.repeat.everyDays || 7) * nextRun });
  const cfg = { ...c.toObject(), sendMode: 'scheduled', startDateTime: `${base.toISODate()}T${c.startDateTime.slice(11, 16)}` };
  const contacts = await resolveRecipients(c.userId, c); // re-check consent / suppression for every run
  if (!contacts.length) {
    await Campaign.updateOne({ _id: c._id }, { $set: { status: 'completed', completedAt: new Date() } });
    return;
  }
  const plan = planSchedule(cfg, contacts);
  const jobs = await createJobs(c, plan.assignments, nextRun);
  await enqueueEmailJobs(jobs);
  c.run = nextRun;
  c.status = 'scheduled';
  c.statistics.total += jobs.length;
  c.estimatedCompletionUTC = plan.estimatedCompletionUTC;
  await c.save();
  await logActivity(c.userId, 'campaign.repeat', `Campaign "${c.name}" scheduled repeat run #${nextRun + 1}`, { entityType: 'Campaign', entityId: c._id });
}

