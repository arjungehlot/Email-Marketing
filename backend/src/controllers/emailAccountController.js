import { EmailAccount, logActivity } from '../models/index.js';
import { HttpError, asyncHandler, encrypt } from '../utils/helpers.js';
import { createAdapter } from '../services/email/adapters.js';
import { verifyDomain } from '../services/email/domainVerification.js';
import { env } from '../config/env.js';

const withFlag = (a) => ({ ...a.toJSON(), hasSecret: !!a.secretEnc });

function checkProvider(b) {
  if (b.provider === 'demo' && !env.EMAIL_DEMO_MODE) throw new HttpError(400, 'Demo provider is disabled (EMAIL_DEMO_MODE=false)');
  if (b.provider === 'smtp' && (!b.host || !b.port)) throw new HttpError(422, 'SMTP host and port are required');
  if (b.provider === 'ses' && !b.region) throw new HttpError(422, 'SES region is required');
}

export const listAccounts = asyncHandler(async (req, res) => {
  const accounts = await EmailAccount.find({ userId: req.user._id }).select('+secretEnc').sort({ isDefault: -1, createdAt: 1 });
  res.json({ data: accounts.map(withFlag), demoModeAvailable: env.EMAIL_DEMO_MODE });
});

export const createAccount = asyncHandler(async (req, res) => {
  const { secret, ...b } = req.body;
  checkProvider(b);
  if (b.provider !== 'demo' && !secret) throw new HttpError(422, 'A password or API key is required');
  const first = !(await EmailAccount.exists({ userId: req.user._id }));
  const acc = await EmailAccount.create({ ...b, userId: req.user._id, secretEnc: encrypt(secret || ''), isDefault: first });
  await logActivity(req.user._id, 'account.created', `Email account "${acc.name}" (${acc.provider}) added`);
  res.status(201).json({ data: acc.toJSON() });
});

export const updateAccount = asyncHandler(async (req, res) => {
  const { secret, ...b } = req.body;
  const acc = await EmailAccount.findOne({ _id: req.params.id, userId: req.user._id }).select('+secretEnc');
  if (!acc) throw new HttpError(404, 'Email account not found');
  Object.assign(acc, b);
  checkProvider(acc);
  if (secret) acc.secretEnc = encrypt(secret); // blank = keep existing credential
  if (b.enabled === false && acc.isDefault) acc.isDefault = false;
  await acc.save();
  res.json({ data: acc.toJSON() });
});

export const deleteAccount = asyncHandler(async (req, res) => {
  const acc = await EmailAccount.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
  if (!acc) throw new HttpError(404, 'Email account not found');
  res.json({ message: 'Email account removed' });
});

export const setDefault = asyncHandler(async (req, res) => {
  const acc = await EmailAccount.findOne({ _id: req.params.id, userId: req.user._id });
  if (!acc) throw new HttpError(404, 'Email account not found');
  if (!acc.enabled) throw new HttpError(409, 'Enable the account before making it the default');
  await EmailAccount.updateMany({ userId: req.user._id }, { $set: { isDefault: false } });
  acc.isDefault = true;
  await acc.save();
  res.json({ data: acc.toJSON() });
});

/**
 * POST /api/email-accounts/test - body is either { id } for a saved account, or a full config (+ secret) to try before saving.
 * With both, the submitted fields override the saved ones (nothing is saved).
 */
export const testConnection = asyncHandler(async (req, res) => {
  const { id, secret, ...cfg } = req.body;
  let adapter;
  let acc;
  try {
    if (id) {
      acc = await EmailAccount.findOne({ _id: id, userId: req.user._id }).select('+secretEnc');
      if (!acc) throw new HttpError(404, 'Email account not found');
      const merged = { ...acc.toObject(), ...cfg };
      checkProvider(merged);
      adapter = createAdapter(merged, secret || undefined);
    } else {
      checkProvider(cfg);
      adapter = createAdapter(cfg, secret || '');
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return res.json({ ok: false, message: e.message });
  }
  const result = await adapter.verify();
  adapter.close?.();
  if (acc && !Object.keys(cfg).length && !secret) {
    // only a test of the stored settings is recorded as the account's "last test"
    acc.lastTest = { at: new Date(), ok: result.ok, message: result.message.slice(0, 300) };
    await acc.save();
  }
  res.json({ ...result, demo: !!adapter.demo });
});

/**
 * POST /api/email-accounts/connect - "Save & connect": verifies the connection first and only saves it when it works.
 * Body: full config (+ secret), optional id to update an existing account. A blank secret keeps the stored one.
 */
export const connectAccount = asyncHandler(async (req, res) => {
  const { id, secret, ...cfg } = req.body;
  let acc = null;
  if (id) {
    acc = await EmailAccount.findOne({ _id: id, userId: req.user._id }).select('+secretEnc');
    if (!acc) throw new HttpError(404, 'Email account not found');
  }
  const merged = { provider: 'smtp', name: 'SMTP connection', ...(acc ? acc.toObject() : {}), ...cfg };
  checkProvider(merged);
  if (!merged.senderEmail) throw new HttpError(422, 'Sender email is required');
  if (!acc && merged.provider !== 'demo' && merged.username && !secret) throw new HttpError(422, 'A password or API key is required');

  let adapter;
  try {
    adapter = createAdapter(merged, secret ? secret : acc ? undefined : '');
  } catch (e) {
    return res.json({ ok: false, saved: false, message: e.message });
  }
  const result = await adapter.verify();
  adapter.close?.();
  if (!result.ok) return res.json({ ...result, saved: false });

  const lastTest = { at: new Date(), ok: true, message: result.message.slice(0, 300) };
  if (acc) {
    Object.assign(acc, cfg, { lastTest });
    if (secret) acc.secretEnc = encrypt(secret);
    await acc.save();
  } else {
    // the first real account becomes the default (a seeded Demo account never blocks that)
    const first = merged.provider === 'demo' ? !(await EmailAccount.exists({ userId: req.user._id })) : !(await EmailAccount.exists({ userId: req.user._id, provider: { $ne: 'demo' }, isDefault: true }));
    if (first) await EmailAccount.updateMany({ userId: req.user._id }, { $set: { isDefault: false } });
    acc = await EmailAccount.create({ ...merged, userId: req.user._id, secretEnc: encrypt(secret || ''), isDefault: first, lastTest });
  }
  await logActivity(req.user._id, 'account.connected', `Email account "${acc.name}" (${acc.provider}) connected`);
  res.json({ ...result, saved: true, demo: !!adapter.demo, data: withFlag(acc) });
});

export const sendTestEmail = asyncHandler(async (req, res) => {
  const acc = await EmailAccount.findOne({ _id: req.params.id, userId: req.user._id }).select('+secretEnc');
  if (!acc) throw new HttpError(404, 'Email account not found');
  const to = req.body.to;
  if (!to || !/^\S+@\S+\.\S+$/.test(to)) throw new HttpError(422, 'Provide a valid recipient address');
  try {
    await createAdapter(acc).send({ to, subject: '[TEST] MailConnect connection test', html: '<p>This is a test message from <strong>MailConnect</strong>. Your email account is working.</p>', text: 'This is a test message from MailConnect. Your email account is working.', headers: {} });
  } catch (e) {
    throw new HttpError(502, `Send failed: ${e.message}`);
  }
  res.json({ message: acc.provider === 'demo' ? 'Demo provider: nothing was delivered' : `Test email sent to ${to}`, demo: acc.provider === 'demo' });
});

export const verifySenderDomain = asyncHandler(async (req, res) => {
  const acc = await EmailAccount.findOne({ _id: req.params.id, userId: req.user._id });
  if (!acc) throw new HttpError(404, 'Email account not found');
  const domain = acc.senderEmail.split('@')[1];
  const result = await verifyDomain(domain, req.body?.dkimSelector);
  acc.domainVerification = { domain, status: result.status, checkedAt: new Date(), details: result.checks };
  await acc.save();
  res.json({ data: result });
});
