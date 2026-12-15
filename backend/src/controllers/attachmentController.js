import fs from 'node:fs/promises';
import multer from 'multer';
import { EmailTemplate, Campaign } from '../models/index.js';
import { HttpError, asyncHandler } from '../utils/helpers.js';
import { MAX_FILE_BYTES, INLINE_TYPES, filePath, mimeFor, saveUpload } from '../services/attachments/attachmentService.js';

export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: 1 } });

export const uploadAttachment = asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No file received');
  res.status(201).json({ data: await saveUpload(req.user._id, req.file) });
});

/** Streams a file the signed-in user owns (used by the preview). Images show inline; everything else downloads. */
export const getAttachment = asyncHandler(async (req, res) => {
  const p = filePath(req.user._id, req.params.storedName);
  try {
    await fs.access(p);
  } catch {
    throw new HttpError(404, 'File not found');
  }
  const type = mimeFor(req.query.name || req.params.storedName);
  const inline = INLINE_TYPES.has(type) || type === 'application/pdf';
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(String(req.query.name || req.params.storedName))}`);
  res.sendFile(p);
});

/** Deletes the file only when no template or campaign still references it. */
export const deleteAttachment = asyncHandler(async (req, res) => {
  const p = filePath(req.user._id, req.params.storedName);
  const q = { userId: req.user._id, 'attachments.storedName': req.params.storedName };
  const [t, c] = await Promise.all([EmailTemplate.exists(q), Campaign.exists(q)]);
  if (!t && !c) await fs.rm(p, { force: true });
  res.json({ message: t || c ? 'File is still used elsewhere and was kept' : 'File deleted' });
});
