import mongoose from 'mongoose';

const contactSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    firstName: { type: String, trim: true, default: '' },
    lastName: { type: String, trim: true, default: '' },
    email: { type: String, required: true, lowercase: true, trim: true },
    company: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: '' },
    tags: [{ type: String, trim: true }],
    customFields: { type: Map, of: String, default: {} },
    timeZone: { type: String, default: '' }, // IANA id; empty => campaign fallback
    lists: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ContactList' }],
    consentStatus: { type: String, enum: ['granted', 'unknown', 'withdrawn'], default: 'unknown' },
    consentSource: { type: String, default: '' },
    consentAt: Date,
    subscriptionStatus: {
      type: String,
      enum: ['subscribed', 'unsubscribed', 'bounced', 'complained'],
      default: 'subscribed',
    },
    unsubscribedAt: Date,
  },
  { timestamps: true }
);

contactSchema.index({ userId: 1, email: 1 }, { unique: true });
contactSchema.index({ userId: 1, createdAt: -1 });
contactSchema.index({ userId: 1, lists: 1 });
contactSchema.index({ userId: 1, tags: 1 });
contactSchema.index({ userId: 1, subscriptionStatus: 1, consentStatus: 1 });
contactSchema.index({ userId: 1, timeZone: 1 });

contactSchema.set('toJSON', {
  flattenMaps: true,
  transform: (_d, ret) => {
    delete ret.__v;
    return ret;
  },
});

export const Contact = mongoose.model('Contact', contactSchema);
