import mongoose from 'mongoose';

/** A file stored under UPLOAD_DIR/<userId>/<storedName>. Only metadata lives in the database. */
export const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true, maxlength: 160 },
    storedName: { type: String, required: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    size: { type: Number, default: 0 },
  },
  { _id: false }
);
