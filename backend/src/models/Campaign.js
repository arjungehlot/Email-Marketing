import mongoose from 'mongoose';
import { attachmentSchema } from './attachmentSchema.js';

export const CAMPAIGN_STATUSES = [
  'draft',
  'scheduled',
  'queued',
  'running',
  'paused',
  'completed',
  'failed',
  'cancelled',
];

const stat = { type: Number, default: 0 };

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: '' },
    category: { type: String, default: 'General' },

    recipientLists: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ContactList' }],
    filters: {
      tags: [String],
      excludeTags: [String],
      timeZones: [String],
    },
    recipientLimit: { type: Number, default: 0, min: 0 }, // 0 = everyone eligible; N = only the first N (import order)
    skipPreviouslyEmailed: { type: Boolean, default: false }, // leave out anyone who already received a mail from this account
    templateId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmailTemplate' },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmailAccount' },
    subject: { type: String, required: true },
    htmlBody: { type: String, default: '' }, // customised copy of the template for this campaign
    textBody: { type: String, default: '' },
    attachments: { type: [attachmentSchema], default: [] },

    // ---- scheduling ----
    sendMode: { type: String, enum: ['now', 'scheduled'], default: 'scheduled' },
    schedulingMode: { type: String, enum: ['campaign_timezone', 'recipient_timezone'], default: 'campaign_timezone' },
    recipientLocalTime: { type: Boolean, default: false }, // convenience mirror of schedulingMode
    campaignTimeZone: { type: String, default: 'UTC' }, // IANA id (also the fallback for contacts without tz)
    startDateTime: { type: String, default: '' }, // local wall-clock "YYYY-MM-DDTHH:mm" in campaignTimeZone
    startAtUTC: Date, // resolved UTC instant of the first send (campaign tz)
    localSendTime: { type: String, default: '10:00' }, // HH:mm wall-clock used for recipient local time mode
    batchSize: { type: Number, default: 20, min: 1 },
    batchIntervalMinutes: { type: Number, default: 15, min: 0 },
    dailyLimit: { type: Number, default: 200, min: 1 },
    allowedDays: { type: [Number], default: [1, 2, 3, 4, 5, 6, 7] }, // luxon weekday 1=Mon .. 7=Sun
    allowedStartTime: { type: String, default: '00:00' },
    allowedEndTime: { type: String, default: '23:59' },
    repeat: {
      enabled: { type: Boolean, default: false },
      everyDays: { type: Number, default: 7 },
      times: { type: Number, default: 1 }, // number of additional runs
    },
    run: { type: Number, default: 0 }, // current run index (0 = first)
    scheduleNotes: [String], // DST warnings etc. resolved at launch time

    status: { type: String, enum: CAMPAIGN_STATUSES, default: 'draft' },
    statistics: {
      total: stat,
      sent: stat,
      delivered: stat,
      opened: stat,
      clicked: stat,
      bounced: stat,
      failed: stat,
      unsubscribed: stat,
      complained: stat,
    },
    estimatedCompletionUTC: Date,
    startedAt: Date,
    completedAt: Date,
    pausedAt: Date,
    failureReason: String,
  },
  { timestamps: true }
);

schema.index({ userId: 1, createdAt: -1 });
schema.index({ userId: 1, status: 1 });
schema.index({ status: 1, startAtUTC: 1 });

export const Campaign = mongoose.model('Campaign', schema);
