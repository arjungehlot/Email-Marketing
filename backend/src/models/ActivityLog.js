import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, required: true }, // campaign.created, campaign.started, consent.import, suppression.removed ...
    message: { type: String, required: true },
    entityType: String,
    entityId: mongoose.Schema.Types.ObjectId,
    meta: mongoose.Schema.Types.Mixed,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
schema.index({ userId: 1, createdAt: -1 });
schema.index({ userId: 1, type: 1, createdAt: -1 });

export const ActivityLog = mongoose.model('ActivityLog', schema);

export async function logActivity(userId, type, message, extra = {}) {
  try {
    await ActivityLog.create({ userId, type, message, ...extra });
  } catch {
    /* activity logging must never break the main flow */
  }
}
