import { EmailLog, EmailJob, Campaign, Suppression, ActivityLog, logActivity, Contact } from '../models/index.js';
import { HttpError, asyncHandler, parsePagination, pageMeta, escapeRegex, dateRangeFilter } from '../utils/helpers.js';
import { retryFailed } from '../services/campaign/campaignService.js';
import { csvCell } from './contactController.js';

function filterFrom(req) {
  const q = req.query;
  const f = { userId: req.user._id, ...dateRangeFilter(q, 'sentAt') };
  if (q.status) f.status = q.status;
  if (q.campaignId) f.campaignId = q.campaignId;
  if (q.provider) f.provider = q.provider;
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), 'i');
    f.$or = [{ recipient: re }, { subject: re }];
  }
  return f;
}

export const listLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = filterFrom(req);
  const { status: _ignored, ...withoutStatus } = filter; // the status chips show the split of everything else
  const [data, total, byStatus] = await Promise.all([
    EmailLog.find(filter, { events: 0 }).sort({ sentAt: -1, _id: -1 }).skip(skip).limit(limit).populate('campaignId', 'name').lean(),
    EmailLog.countDocuments(filter),
    EmailLog.aggregate([{ $match: withoutStatus }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  res.json({ data, pagination: pageMeta(page, limit, total), summary: Object.fromEntries(byStatus.map((r) => [r._id, r.n])), serverTime: new Date().toISOString() });
});

export const getLog = asyncHandler(async (req, res) => {
  const log = await EmailLog.findOne({ _id: req.params.id, userId: req.user._id }).populate('campaignId', 'name').lean();
  if (!log) throw new HttpError(404, 'Log not found');
  const job = log.jobId ? await EmailJob.findById(log.jobId).lean() : null;
  res.json({ data: log, job });
});

export const retryLog = asyncHandler(async (req, res) => {
  const log = await EmailLog.findOne({ _id: req.params.id, userId: req.user._id });
  if (!log || !log.jobId) throw new HttpError(404, 'Log not found');
  if (log.status !== 'failed') throw new HttpError(409, 'Only failed emails can be retried');
  const job = await EmailJob.findById(log.jobId);
  if (job?.permanentFailure) throw new HttpError(409, 'This failure is permanent (e.g. invalid or suppressed address) and is not eligible for retry');
  const campaign = await Campaign.findById(log.campaignId);
  if (!campaign) throw new HttpError(404, 'Campaign no longer exists');
  res.json(await retryFailed(campaign, [log.jobId]));
});

export const exportLogs = asyncHandler(async (req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="email-activity.csv"');
  res.write('Recipient,Subject,Campaign,Sent At (UTC),Time Zone,Provider,Status,Opens,Clicks,Error\n');
  const names = new Map((await Campaign.find({ userId: req.user._id }, { name: 1 }).lean()).map((c) => [String(c._id), c.name]));
  for await (const l of EmailLog.find(filterFrom(req), { events: 0 }).sort({ sentAt: -1 }).limit(200000).lean().cursor()) {
    res.write([l.recipient, l.subject, names.get(String(l.campaignId)) || '', l.sentAt?.toISOString(), l.timeZone, l.demo ? `${l.provider} (DEMO)` : l.provider, l.status, l.openCount, l.clickCount, l.errorDetails].map(csvCell).join(',') + '\n');
  }
  res.end();
});

// ---------------------------------------------------------------- suppression
export const listSuppressions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { userId: req.user._id };
  if (req.query.reason) filter.reason = req.query.reason;
  if (req.query.search) filter.email = new RegExp(escapeRegex(req.query.search), 'i');
  const [data, total, counts] = await Promise.all([
    Suppression.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Suppression.countDocuments(filter),
    Suppression.aggregate([{ $match: { userId: req.user._id } }, { $group: { _id: '$reason', n: { $sum: 1 } } }]),
  ]);
  res.json({ data, pagination: pageMeta(page, limit, total), counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
});

export const addSuppressions = asyncHandler(async (req, res) => {
  const { emails, reason } = req.body;
  const unique = [...new Set(emails)];
  const ops = unique.map((email) => ({ updateOne: { filter: { userId: req.user._id, email }, update: { $setOnInsert: { userId: req.user._id, email, reason, source: 'added manually' } }, upsert: true } }));
  const r = await Suppression.bulkWrite(ops);
  await Contact.updateMany({ userId: req.user._id, email: { $in: unique } }, { $set: { subscriptionStatus: 'unsubscribed', unsubscribedAt: new Date() } });
  await EmailJob.updateMany({ userId: req.user._id, email: { $in: unique }, status: { $in: ['pending', 'queued'] } }, { $set: { status: 'skipped', permanentFailure: true, lastError: 'Suppressed' } });
  await logActivity(req.user._id, 'suppression.added', `${r.upsertedCount} address(es) added to the suppression list`);
  res.status(201).json({ added: r.upsertedCount });
});

export const removeSuppression = asyncHandler(async (req, res) => {
  const s = await Suppression.findOne({ _id: req.params.id, userId: req.user._id });
  if (!s) throw new HttpError(404, 'Suppression not found');
  if (['hard_bounce', 'complaint'].includes(s.reason) && req.query.force !== 'true') {
    throw new HttpError(409, `Removing a ${s.reason.replace('_', ' ')} suppression is not recommended: mailing these addresses damages your sender reputation. Confirm to force removal.`);
  }
  await s.deleteOne();
  // Re-subscribe but require NEW consent before any marketing email can go out
  await Contact.updateMany({ userId: req.user._id, email: s.email }, { $set: { subscriptionStatus: 'subscribed', consentStatus: 'unknown', consentSource: '' } });
  await logActivity(req.user._id, 'suppression.removed', `${s.email} removed from suppression list (${s.reason}). Fresh consent is required before emailing.`);
  res.json({ message: 'Removed. The contact needs fresh consent before it can receive campaigns.' });
});

export const exportSuppressions = asyncHandler(async (req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="suppression-list.csv"');
  res.write('Email,Reason,Source,Added\n');
  for await (const s of Suppression.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean().cursor()) {
    res.write([s.email, s.reason, s.source, s.createdAt?.toISOString()].map(csvCell).join(',') + '\n');
  }
  res.end();
});

export const auditLog = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25 });
  const filter = { userId: req.user._id };
  if (req.query.type) filter.type = new RegExp('^' + escapeRegex(req.query.type));
  const [data, total] = await Promise.all([ActivityLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(), ActivityLog.countDocuments(filter)]);
  res.json({ data, pagination: pageMeta(page, limit, total) });
});
