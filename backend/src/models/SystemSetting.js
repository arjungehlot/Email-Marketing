import mongoose from 'mongoose';
import { MODULE_KEYS } from '../utils/modules.js';

/** Platform-wide switches controlled by the super admin (one document, key = "platform"). */
const schema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    allowRegistration: { type: Boolean, default: true }, // public "Create an account" page
    requireApproval: { type: Boolean, default: false }, // self-registered users wait for approval
    defaultPermissions: { type: [String], default: () => [...MODULE_KEYS] }, // access given to self-registered users
  },
  { timestamps: true }
);

export const SystemSetting = mongoose.model('SystemSetting', schema);

export const getPlatform = () => SystemSetting.findOneAndUpdate({ key: 'platform' }, { $setOnInsert: { key: 'platform' } }, { upsert: true, new: true });
