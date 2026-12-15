import mongoose from 'mongoose';
import { MODULE_KEYS } from '../utils/modules.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['superadmin', 'admin', 'user'], default: 'user' }, // 'admin' = legacy first workspace owner
    status: { type: String, enum: ['active', 'pending', 'suspended'], default: 'active' },
    permissions: { type: [String], default: () => [...MODULE_KEYS] }, // modules the user may open (super admins always have all)
    lastLoginAt: Date,
    passwordChangedAt: Date, // tokens issued before this are rejected
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    settings: {
      workspaceName: { type: String, default: 'My Workspace' },
      companyName: { type: String, default: '' },
      companyAddress: { type: String, default: '' }, // required in footer by CAN-SPAM
      defaultTimeZone: { type: String, default: 'UTC' },
      trackOpens: { type: Boolean, default: true },
      trackClicks: { type: Boolean, default: true },
      defaultDailyLimit: { type: Number, default: 200 },
    },
  },
  { timestamps: true }
);

userSchema.index({ status: 1, createdAt: -1 });
userSchema.index({ role: 1 });

userSchema.set('toJSON', {
  transform: (_d, ret) => {
    delete ret.passwordHash;
    delete ret.__v;
    delete ret.passwordChangedAt;
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);
