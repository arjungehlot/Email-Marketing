import { cleanAttachmentRefs } from '../services/attachments/attachmentService.js';
import { Campaign, EmailTemplate, ContactList, EmailJob, EmailLog, EmailAccount, logActivity } from '../models/index.js';
import { HttpError, asyncHandler, parsePagination, pageMeta, escapeRegex, parseSort, dateRangeFilter } from '../utils/helpers.js';
import { launchCampaign, pauseCampaign, resumeCampaign, cancelCampaign, retryFailed, previewCampaign, resolveRecipients } from '../services/campaign/campaignService.js';

/** Map the wizard payload (startDate/startTime) onto the stored campaign fields. */
function toDoc(body, existing = {}) {
  const { startDate, startTime, ...rest } = body;
  const doc = { ...rest };
  if (startDate || startTime) {
    const cur = existing.startDateTime || '';
    doc.startDateTime = `${startDate || cur.slice(0, 10)}T${startTime || cur.slice(11, 16) || '10:00'}`;
  }
  if (doc.schedulingMode) doc.recipientLocalTime = doc.schedulingMode === 'recipient_timezone';
  return doc;
}

async function hydrateContent(userId, doc) {
  if (doc.templateId && (!doc.htmlBody || !doc.subject)) {
    const t = await EmailTemplate.findOne({ _id: doc.templateId, userId });
    if (!t) throw new HttpError(404, 'Template not found');
    doc.htmlBody ||= t.htmlBody;
    doc.textBody ||= t.textBody;
    doc.subject ||= t.subject;
    if (doc.attachments === undefined) doc.attachments = t.attachments.map((a) => a.toObject());
  }
  if (doc.attachments) doc.attachments = await cleanAttachmentRefs(userId, doc.attachments);
  if (doc.recipientLists?.length) {
    const n = await ContactList.countDocuments({ _id: { $in: doc.recipientLists }, userId });
    if (n !== doc.recipientLists.length) throw new HttpError(404, 'One or more lists were not found');
  }
  if (doc.accountId && !(await EmailAccount.exists({ _id: doc.accountId, userId }))) throw new HttpError(404, 'Email account not found');
  return doc;
}

const own = async (req) => {
  const c = await Campaign.findOne({ _id: req.params.id, userId: req.user._id });
  if (!c) throw new HttpError(404, 'Campaign not found');
  return c;
};

export const listCampaigns = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { userId: req.user._id, ...dateRangeFilter(req.query, 'createdAt') };
  if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
  if (req.query.search) filter.name = new RegExp(escapeRegex(req.query.search), 'i');
  const sort = parseSort(req.query, ['createdAt', 'name', 'status', 'startAtUTC']);
  const [data, total] = await Promise.all([Campaign.find(filter, { htmlBody: 0, textBody: 0 }).sort(sort).skip(skip).limit(limit).lean(), Campaign.countDocuments(filter)]);
  res.json({ data, pagination: pageMeta(page, limit, total) });
});

export const getCampaign = asyncHandler(async (req, res) => {
  const c = await own(req);
  const jobStats = await EmailJob.aggregate([{ $match: { campaignId: c._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  res.json({ data: c, jobStats: Object.fromEntries(jobStats.map((s) => [s._id, s.n])) });
});

export const createCampaign = asyncHandler(async (req, res) => {
  const doc = await hydrateContent(req.user._id, toDoc(req.body));
  if (!doc.campaignTimeZone) doc.campaignTimeZone = req.user.settings.defaultTimeZone;
  const c = await Campaign.create({ ...doc, userId: req.user._id, status: 'draft' });
  await logActivity(req.user._id, 'campaign.created', `Campaign "${c.name}" created`, { entityType: 'Campaign', entityId: c._id });
  res.status(201).json({ data: c });
});

export const updateCampaign = asyncHandler(async (req, res) => {
  const c = await own(req);
  if (c.status !== 'draft') throw new HttpError(409, 'Only draft campaigns can be edited. Pause or cancel it first, or duplicate it.');
  const doc = await hydrateContent(req.user._id, toDoc(req.body, c));
  Object.assign(c, doc);
  await c.save();
  res.json({ data: c });
});

export const deleteCampaign = asyncHandler(async (req, res) => {
  const c = await own(req);
  if (['scheduled', 'queued', 'running', 'paused'].includes(c.status)) throw new HttpError(409, 'Cancel the campaign before deleting it');
  await Promise.all([EmailJob.deleteMany({ campaignId: c._id }), c.deleteOne()]); // logs are kept for audit/analytics
  res.json({ message: 'Campaign deleted' });
});

export const duplicateCampaign = asyncHandler(async (req, res) => {
  const c = (await own(req)).toObject();
  const { _id, createdAt, updatedAt, statistics, status, startAtUTC, estimatedCompletionUTC, startedAt, completedAt, pausedAt, run, scheduleNotes, failureReason, ...rest } = c;
  const copy = await Campaign.create({ ...rest, name: `${c.name} (copy)`, status: 'draft', startDateTime: '' });
  res.status(201).json({ data: copy });
});

export const start = asyncHandler(async (req, res) => {
  const c = await own(req);
  res.json({ data: await launchCampaign(c, req.user, req.body.mode) });
});
export const pause = asyncHandler(async (req, res) => res.json({ data: await pauseCampaign(await own(req)) }));
export const resume = asyncHandler(async (req, res) => res.json({ data: await resumeCampaign(await own(req)) }));
export const cancel = asyncHandler(async (req, res) => res.json({ data: await cancelCampaign(await own(req)) }));
export const retry = asyncHandler(async (req, res) => res.json(await retryFailed(await own(req))));

/** Wizard helpers - no persistence */
export const preview = asyncHandler(async (req, res) => {
  const doc = toDoc(req.body);
  res.json(await previewCampaign(req.user._id, doc));
});

export const estimate = asyncHandler(async (req, res) => {
  const doc = toDoc(req.body);
  const { Contact } = await import('../models/index.js');
  const { recipientFilter } = await import('../services/campaign/campaignService.js');
  const base = { userId: req.user._id };
  const lists = doc.recipientLists || [];
  if (!lists.length) return res.json({ eligible: 0, total: 0, unsubscribed: 0, bounced: 0, noConsent: 0 });
  const rawFilter = { ...base, lists: { $in: lists } };
  const [total, rr, unsubscribed, bounced, noConsent] = await Promise.all([
    Contact.countDocuments(rawFilter),
    resolveRecipients(req.user._id, doc, { stats: true }),
    Contact.countDocuments({ ...rawFilter, subscriptionStatus: 'unsubscribed' }),
    Contact.countDocuments({ ...rawFilter, subscriptionStatus: { $in: ['bounced', 'complained'] } }),
    Contact.countDocuments({ ...rawFilter, consentStatus: { $ne: 'granted' } }),
  ]);
  void recipientFilter;
  res.json({ total, eligible: rr.list.length, baseEligible: rr.baseCount, alreadyEmailed: rr.alreadyEmailed, unsubscribed, bounced, noConsent });
});

export const campaignLogs = asyncHandler(async (req, res) => {
  await own(req);
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { campaignId: req.params.id, userId: req.user._id };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) filter.recipient = new RegExp(escapeRegex(req.query.search), 'i');
  const [data, total] = await Promise.all([EmailLog.find(filter).sort({ sentAt: -1 }).skip(skip).limit(limit).lean(), EmailLog.countDocuments(filter)]);
  res.json({ data, pagination: pageMeta(page, limit, total) });
});

/** Queue view: pending / queued jobs with their scheduled times. */
export const scheduledEmails = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { userId: req.user._id, status: { $in: req.query.status ? String(req.query.status).split(',') : ['pending', 'queued', 'processing'] } };
  if (req.query.campaignId) filter.campaignId = req.query.campaignId;
  if (req.query.timeZone) filter.timeZone = req.query.timeZone;
  if (req.query.search) filter.email = new RegExp(escapeRegex(req.query.search), 'i');
  Object.assign(filter, dateRangeFilter(req.query, 'scheduledAtUTC'));
  const [data, total] = await Promise.all([
    EmailJob.find(filter).sort({ scheduledAtUTC: 1 }).skip(skip).limit(limit).populate('campaignId', 'name status').lean(),
    EmailJob.countDocuments(filter),
  ]);
  res.json({ data, pagination: pageMeta(page, limit, total) });
});
