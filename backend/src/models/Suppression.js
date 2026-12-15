import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    reason: { type: String, enum: ['unsubscribe', 'hard_bounce', 'complaint', 'manual'], required: true },
    source: { type: String, default: '' },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign' },
  },
  { timestamps: true }
);
schema.index({ userId: 1, email: 1 }, { unique: true });
schema.index({ userId: 1, reason: 1, createdAt: -1 });

export const Suppression = mongoose.model('Suppression', schema);
