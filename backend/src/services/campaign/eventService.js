import { Campaign, Contact, EmailJob, EmailLog, Suppression, logActivity } from '../../models/index.js';
import { checkCompletion } from './campaignService.js';

const RANK = { sent: 1, delivered: 2, opened: 3, clicked: 4 };

export async function suppressEmail(userId, email, reason, { source = '', campaignId } = {}) {
  email = String(email).toLowerCase().trim();
  await Suppression.updateOne({ userId, email }, { $setOnInsert: { userId, email, reason, source, campaignId } }, { upsert: true });
  const contactStatus = reason === 'hard_bounce' ? 'bounced' : reason === 'complaint' ? 'complained' : 'unsubscribed';
  await Contact.updateMany({ userId, email }, { $set: { subscriptionStatus: contactStatus, unsubscribedAt: new Date() } });
  // pending emails to this address must never go out
  const pending = await EmailJob.find({ userId, email, status: { $in: ['pending', 'queued'] } }, { campaignId: 1 }).lean();
  if (pending.length) {
    await EmailJob.updateMany({ _id: { $in: pending.map((j) => j._id) } }, { $set: { status: 'skipped', permanentFailure: true, lastError: `Suppressed (${reason})` } });
    for (const id of new Set(pending.map((j) => String(j.campaignId)))) await checkCompletion(id);
  }
}

/**
 * Apply a delivery / engagement event to a log and the campaign counters.
 * Counters only move the first time an event of that type is seen for the log.
 * Note: "delivered" is what the PROVIDER reports; it is not proof of inbox placement.
 */
export async function applyEvent(log, type, meta = {}) {
  const now = new Date();
  const set = {};
  const inc = {};
  const stat = {};
  const upgrade = (s) => {
    if ((RANK[s] || 0) > (RANK[log.status] || 0)) set.status = s;
  };

  switch (type) {
    case 'delivered':
      if (!log.deliveredAt) { set.deliveredAt = now; stat.delivered = 1; }
      upgrade('delivered');
      break;
    case 'opened':
      if (!log.deliveredAt) { set.deliveredAt = now; stat.delivered = 1; }
      if (!log.openedAt) { set.openedAt = now; stat.opened = 1; }
      inc.openCount = 1;
      upgrade('opened');
      break;
    case 'clicked':
      if (!log.deliveredAt) { set.deliveredAt = now; stat.delivered = 1; }
      if (!log.openedAt) { set.openedAt = now; stat.opened = 1; }
      if (!log.clickedAt) { set.clickedAt = now; stat.clicked = 1; }
      inc.clickCount = 1;
      upgrade('clicked');
      break;
    case 'bounced':
      if (log.status !== 'bounced') { set.status = 'bounced'; set.errorDetails = meta.reason || 'Bounced'; stat.bounced = 1; }
      break;
    case 'complained':
      if (log.status !== 'complained') { set.status = 'complained'; stat.complained = 1; }
      break;
    case 'unsubscribed':
      if (log.status !== 'unsubscribed') { set.status = 'unsubscribed'; stat.unsubscribed = 1; }
      break;
    default:
      return log;
  }

  const update = { $push: { events: { type, at: now, meta } } };
  if (Object.keys(set).length) update.$set = set;
  if (Object.keys(inc).length) update.$inc = inc;
  const fresh = await EmailLog.findByIdAndUpdate(log._id, update, { new: true });

  if (log.campaignId && Object.keys(stat).length) {
    await Campaign.updateOne({ _id: log.campaignId }, { $inc: Object.fromEntries(Object.entries(stat).map(([k, v]) => [`statistics.${k}`, v])) });
  }

  if (type === 'bounced' && meta.hard !== false) {
    await suppressEmail(log.userId, log.recipient, 'hard_bounce', { source: 'provider webhook', campaignId: log.campaignId });
    await logActivity(log.userId, 'email.bounced', `Hard bounce suppressed: ${log.recipient}`, { entityType: 'Campaign', entityId: log.campaignId });
  } else if (type === 'complained') {
    await suppressEmail(log.userId, log.recipient, 'complaint', { source: 'provider webhook', campaignId: log.campaignId });
    await logActivity(log.userId, 'email.complaint', `Spam complaint suppressed: ${log.recipient}`, { entityType: 'Campaign', entityId: log.campaignId });
  }
  return fresh;
}
