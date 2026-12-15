import mongoose from 'mongoose';
import { Campaign, Contact, EmailLog, EmailJob, ActivityLog } from '../models/index.js';
import { asyncHandler, dateRangeFilter } from '../utils/helpers.js';

const oid = (s) => new mongoose.Types.ObjectId(s);
const flag = (cond) => ({ $sum: { $cond: [cond, 1, 0] } });

const totalsGroup = {
  sent: flag({ $ne: ['$status', 'failed'] }), // accepted by the provider
  failed: flag({ $eq: ['$status', 'failed'] }),
  delivered: flag({ $ne: [{ $ifNull: ['$deliveredAt', null] }, null] }), // PROVIDER-reported, not inbox placement
  bounced: flag({ $eq: ['$status', 'bounced'] }),
  opened: flag({ $ne: [{ $ifNull: ['$openedAt', null] }, null] }),
  clicked: flag({ $ne: [{ $ifNull: ['$clickedAt', null] }, null] }),
  unsubscribed: flag({ $eq: ['$status', 'unsubscribed'] }),
  complained: flag({ $eq: ['$status', 'complained'] }),
};

const rate = (n, d) => (d > 0 ? Math.round((n / d) * 10000) / 100 : 0);
const withRates = (t = {}) => {
  const x = { sent: 0, failed: 0, delivered: 0, bounced: 0, opened: 0, clicked: 0, unsubscribed: 0, complained: 0, ...t };
  return {
    ...x,
    deliveryRate: rate(x.delivered, x.sent),
    bounceRate: rate(x.bounced, x.sent),
    openRate: rate(x.opened, x.sent),
    clickRate: rate(x.clicked, x.sent),
    unsubscribeRate: rate(x.unsubscribed, x.sent),
  };
};

function logMatch(req) {
  const q = req.query;
  const m = { userId: req.user._id, ...dateRangeFilter(q, 'sentAt') };
  if (q.campaignId) m.campaignId = oid(q.campaignId);
  if (q.listId) m.listIds = oid(q.listId);
  if (q.provider) m.provider = q.provider;
  if (!m.sentAt) m.sentAt = { $ne: null };
  return m;
}

export const analytics = asyncHandler(async (req, res) => {
  const match = logMatch(req);
  const tz = req.user.settings?.defaultTimeZone || 'UTC';
  const [totals, daily, byCampaign, byCountry, byProvider] = await Promise.all([
    EmailLog.aggregate([{ $match: match }, { $group: { _id: null, ...totalsGroup } }]),
    EmailLog.aggregate([
      { $match: match },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$sentAt', timezone: tz } }, ...totalsGroup } },
      { $sort: { _id: 1 } },
    ]),
    EmailLog.aggregate([{ $match: match }, { $group: { _id: '$campaignId', ...totalsGroup } }, { $sort: { sent: -1 } }, { $limit: 15 }]),
    EmailLog.aggregate([{ $match: { ...match, country: { $nin: [null, ''] } } }, { $group: { _id: '$country', ...totalsGroup } }, { $sort: { sent: -1 } }, { $limit: 15 }]),
    EmailLog.aggregate([{ $match: match }, { $group: { _id: '$provider', ...totalsGroup } }]),
  ]);
  const names = new Map((await Campaign.find({ _id: { $in: byCampaign.map((c) => c._id).filter(Boolean) } }, { name: 1 }).lean()).map((c) => [String(c._id), c.name]));
  const { _id: _ignore, ...t } = totals[0] || {};
  res.json({
    totals: withRates(t),
    daily: daily.map(({ _id, ...r }) => ({ date: _id, ...withRates(r) })),
    campaigns: byCampaign.map(({ _id, ...r }) => ({ campaignId: _id, name: names.get(String(_id)) || 'Deleted campaign', ...withRates(r) })),
    countries: byCountry.map(({ _id, ...r }) => ({ country: _id, ...withRates(r) })),
    providers: byProvider.map(({ _id, ...r }) => ({ provider: _id, ...withRates(r) })),
    notes: {
      delivered: 'Delivered = accepted/delivered according to the email provider (via webhooks where supported). It does not guarantee inbox placement; messages can still land in spam.',
      opens: 'Open tracking uses a tiny image and is approximate: privacy features (e.g. Apple Mail Privacy Protection) can inflate or hide opens.',
    },
  });
});

export const dashboard = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const tz = req.user.settings?.defaultTimeZone || 'UTC';
  const since = new Date(Date.now() - 30 * 86400_000);
  const [totalContacts, totalCampaigns, totals, daily, recent, upcoming, activity, running] = await Promise.all([
    Contact.countDocuments({ userId }),
    Campaign.countDocuments({ userId }),
    EmailLog.aggregate([{ $match: { userId, sentAt: { $ne: null } } }, { $group: { _id: null, ...totalsGroup } }]),
    EmailLog.aggregate([
      { $match: { userId, sentAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$sentAt', timezone: tz } }, ...totalsGroup } },
      { $sort: { _id: 1 } },
    ]),
    Campaign.find({ userId }, { name: 1, status: 1, statistics: 1, createdAt: 1, campaignTimeZone: 1 }).sort({ createdAt: -1 }).limit(6).lean(),
    Campaign.find({ userId, status: { $in: ['scheduled', 'queued'] } }, { name: 1, startAtUTC: 1, campaignTimeZone: 1, schedulingMode: 1, localSendTime: 1, 'statistics.total': 1 }).sort({ startAtUTC: 1 }).limit(6).lean(),
    ActivityLog.find({ userId }).sort({ createdAt: -1 }).limit(10).lean(),
    EmailJob.countDocuments({ userId, status: { $in: ['pending', 'queued', 'processing'] } }),
  ]);
  const { _id: _i, ...t } = totals[0] || {};
  res.json({
    stats: { totalContacts, totalCampaigns, ...withRates(t), pendingEmails: running },
    performance: daily.map(({ _id, ...r }) => ({ date: _id, ...withRates(r) })),
    recentCampaigns: recent.map((c) => ({ ...c, deliveryRate: rate(c.statistics?.delivered || 0, c.statistics?.sent || 0) })),
    upcomingCampaigns: upcoming,
    activity,
  });
});
