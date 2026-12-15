import { EmailTemplate } from '../models/index.js';
import { HttpError, asyncHandler, parsePagination, pageMeta, escapeRegex, parseSort } from '../utils/helpers.js';
import { pickAccount } from '../services/campaign/campaignService.js';
import { createAdapter } from '../services/email/adapters.js';
import { buildMessage, renderVars } from '../services/email/renderService.js';
import { EmailAccount } from '../models/index.js';
import { cleanAttachmentRefs, resolveAttachments } from '../services/attachments/attachmentService.js';

const SAMPLE = { firstName: 'Alex', lastName: 'Morgan', email: 'alex@example.com', companyName: 'Acme Inc' };

export const listTemplates = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 12 });
  const filter = { userId: req.user._id };
  if (req.query.search) filter.$or = [{ name: new RegExp(escapeRegex(req.query.search), 'i') }, { subject: new RegExp(escapeRegex(req.query.search), 'i') }];
  if (req.query.category) filter.category = req.query.category;
  if (req.query.status) filter.status = req.query.status;
  const sort = parseSort(req.query, ['updatedAt', 'createdAt', 'name'], { updatedAt: -1 });
  const [data, total, categories] = await Promise.all([
    EmailTemplate.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    EmailTemplate.countDocuments(filter),
    EmailTemplate.distinct('category', { userId: req.user._id }),
  ]);
  res.json({ data, categories: categories.sort(), pagination: pageMeta(page, limit, total) });
});

export const getTemplate = asyncHandler(async (req, res) => {
  const t = await EmailTemplate.findOne({ _id: req.params.id, userId: req.user._id });
  if (!t) throw new HttpError(404, 'Template not found');
  res.json({ data: t });
});

export const createTemplate = asyncHandler(async (req, res) => {
  const body = { ...req.body };
  if (body.attachments) body.attachments = await cleanAttachmentRefs(req.user._id, body.attachments);
  res.status(201).json({ data: await EmailTemplate.create({ ...body, userId: req.user._id }) });
});

export const updateTemplate = asyncHandler(async (req, res) => {
  const body = { ...req.body };
  if (body.attachments) body.attachments = await cleanAttachmentRefs(req.user._id, body.attachments);
  const t = await EmailTemplate.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, body, { new: true, runValidators: true });
  if (!t) throw new HttpError(404, 'Template not found');
  res.json({ data: t });
});

export const deleteTemplate = asyncHandler(async (req, res) => {
  const r = await EmailTemplate.deleteOne({ _id: req.params.id, userId: req.user._id });
  if (!r.deletedCount) throw new HttpError(404, 'Template not found');
  res.json({ message: 'Template deleted' });
});

export const duplicateTemplate = asyncHandler(async (req, res) => {
  const t = await EmailTemplate.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!t) throw new HttpError(404, 'Template not found');
  const { _id, createdAt, updatedAt, ...rest } = t;
  res.status(201).json({ data: await EmailTemplate.create({ ...rest, name: `${t.name} (copy)`, isDefault: false, status: 'draft' }) });
});

export const previewTemplate = asyncHandler(async (req, res) => {
  const { htmlBody = '', subject = '' } = req.body || {};
  res.json({ html: renderVars(htmlBody, SAMPLE, { html: true }), subject: renderVars(subject, SAMPLE) });
});

/** Sends a real test message through a configured account (clearly marked [TEST]). */
export const sendTest = asyncHandler(async (req, res) => {
  const t = await EmailTemplate.findOne({ _id: req.params.id, userId: req.user._id });
  if (!t) throw new HttpError(404, 'Template not found');
  const account = req.body.accountId ? await EmailAccount.findOne({ _id: req.body.accountId, userId: req.user._id }).select('+secretEnc') : await pickAccount(req.user._id);
  if (!account) throw new HttpError(422, 'Add an email account first');
  const acc = await EmailAccount.findById(account._id).select('+secretEnc');
  const msg = buildMessage({
    campaign: { subject: req.body.subject ?? t.subject, htmlBody: req.body.htmlBody ?? t.htmlBody, textBody: req.body.textBody ?? t.textBody },
    contact: { ...SAMPLE, company: SAMPLE.companyName, _id: 'test' },
    user: req.user,
    forTest: true,
  });
  try {
    const files = await cleanAttachmentRefs(req.user._id, req.body.attachments ?? t.attachments);
    await createAdapter(acc).send({ to: req.body.to, subject: msg.subject, html: msg.html, text: msg.text, headers: {}, attachments: await resolveAttachments(req.user._id, files) });
  } catch (e) {
    throw new HttpError(502, `Test email failed: ${e.message}`);
  }
  res.json({ message: acc.provider === 'demo' ? 'Demo provider: nothing was delivered' : `Test email sent to ${req.body.to}`, demo: acc.provider === 'demo' });
});
