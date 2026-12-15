import mongoose from 'mongoose';

export const LOG_STATUSES = [
  'sent',
  'delivered',
  'opened',
  'clicked',
  'bounced',
  'failed',
  'unsubscribed',
  'complained',
];

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign' },
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmailJob' },
    contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
    recipient: { type: String, required: true },
    subject: String,
    sentAt: Date,
    timeZone: String,
    country: String,
    listIds: [{ type: mongoose.Schema.Types.ObjectId }],
    provider: String, // smtp | ses | sendgrid | demo
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmailAccount' },
    providerMessageId: String,
    status: { type: String, enum: LOG_STATUSES, default: 'sent' },
    errorDetails: String,
    demo: { type: Boolean, default: false },
    openCount: { type: Number, default: 0 },
    clickCount: { type: Number, default: 0 },
    openedAt: Date,
    clickedAt: Date,
    deliveredAt: Date,
    events: [{ type: { type: String }, at: Date, meta: mongoose.Schema.Types.Mixed, _id: false }],
  },
  { timestamps: true }
);

schema.index({ userId: 1, sentAt: -1 });
schema.index({ userId: 1, status: 1, sentAt: -1 });
schema.index({ campaignId: 1, status: 1 });
schema.index({ providerMessageId: 1 });
schema.index({ jobId: 1 });
schema.index({ accountId: 1, sentAt: -1 });

export const EmailLog = mongoose.model('EmailLog', schema);
