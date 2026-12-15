import mongoose from 'mongoose';
import { attachmentSchema } from './attachmentSchema.js';

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    subject: { type: String, default: '', maxlength: 300 },
    htmlBody: { type: String, default: '' },
    textBody: { type: String, default: '' },
    editorMode: { type: String, enum: ['visual', 'html'], default: 'html' }, // how the author edits it
    visualBody: { type: String, default: '' }, // editable fragment used by the visual editor
    attachments: { type: [attachmentSchema], default: [] },
    category: { type: String, default: 'General', trim: true },
    status: { type: String, enum: ['draft', 'active'], default: 'active' },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);
schema.index({ userId: 1, updatedAt: -1 });
schema.index({ userId: 1, category: 1 });

export const EmailTemplate = mongoose.model('EmailTemplate', schema);
