import mongoose from 'mongoose';

export const JOB_STATUSES = ['pending', 'queued', 'processing', 'sent', 'failed', 'cancelled', 'skipped'];

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true },
    contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
    email: { type: String, required: true },
    run: { type: Number, default: 0 },
    // Idempotency: one job per campaign + contact + run
    idempotencyKey: { type: String, required: true, unique: true },
    timeZone: { type: String, required: true }, // effective IANA tz used to schedule this recipient
    scheduledAtUTC: { type: Date, required: true },
    status: { type: String, enum: JOB_STATUSES, default: 'pending' },
    seq: { type: Number, default: 0 }, // bumped on each (re)enqueue; stale queue jobs with old seq are ignored
    attempts: { type: Number, default: 0 },
    lastError: String,
    permanentFailure: { type: Boolean, default: false }, // true => not eligible for retry
    providerMessageId: String,
    sentAt: Date,
    logId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmailLog' },
  },
  { timestamps: true }
);

schema.index({ campaignId: 1, status: 1, scheduledAtUTC: 1 });
schema.index({ userId: 1, status: 1, scheduledAtUTC: 1 });
schema.index({ campaignId: 1, run: 1 });

export const EmailJob = mongoose.model('EmailJob', schema);
