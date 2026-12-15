import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    provider: { type: String, enum: ['smtp', 'ses', 'sendgrid', 'demo'], required: true },
    host: String,
    port: Number,
    secure: { type: Boolean, default: false },
    region: String, // SES
    username: String, // SMTP user or SES access key id
    secretEnc: { type: String, select: false }, // AES-256-GCM encrypted password / API key / secret access key
    senderName: { type: String, default: '' },
    senderEmail: { type: String, required: true, lowercase: true },
    replyTo: { type: String, default: '' },
    dailyLimit: { type: Number, default: 500 }, // provider quota enforced by the worker
    isDefault: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
    lastTest: { at: Date, ok: Boolean, message: String },
    domainVerification: {
      domain: String,
      status: { type: String, enum: ['unverified', 'partial', 'verified'], default: 'unverified' },
      checkedAt: Date,
      details: mongoose.Schema.Types.Mixed,
    },
  },
  { timestamps: true }
);
schema.index({ userId: 1, isDefault: 1 });

// Credentials never leave the server.
schema.set('toJSON', {
  transform: (_d, ret) => {
    delete ret.secretEnc;
    delete ret.__v;
    return ret;
  },
});

export const EmailAccount = mongoose.model('EmailAccount', schema);
