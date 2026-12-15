import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);
schema.index({ userId: 1, name: 1 }, { unique: true });

export const ContactList = mongoose.model('ContactList', schema);
