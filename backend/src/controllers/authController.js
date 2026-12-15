import bcrypt from 'bcryptjs';
import { User, Campaign, logActivity, getPlatform } from '../models/index.js';
import { signToken } from '../middleware/auth.js';
import { HttpError, asyncHandler } from '../utils/helpers.js';
import { seedDefaultTemplates } from '../utils/defaultTemplates.js';

/** Public: lets the login page know whether "Create an account" should be shown. */
export const publicConfig = asyncHandler(async (_req, res) => {
  const p = await getPlatform();
  res.json({ allowRegistration: p.allowRegistration, requireApproval: p.requireApproval });
});

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const isFirst = (await User.estimatedDocumentCount()) === 0;
  const platform = await getPlatform();
  if (!isFirst && !platform.allowRegistration) throw new HttpError(403, 'Sign-ups are disabled. Please ask your administrator to create an account for you.');
  if (await User.exists({ email })) throw new HttpError(409, 'An account with this email already exists');
  const pending = !isFirst && platform.requireApproval;
  const user = await User.create({
    name, email, passwordHash: await bcrypt.hash(password, 12), role: isFirst ? 'admin' : 'user',
    status: pending ? 'pending' : 'active', permissions: isFirst ? undefined : platform.defaultPermissions,
  });
  await seedDefaultTemplates(user._id);
  await logActivity(user._id, 'user.registered', pending ? 'Workspace created (awaiting approval)' : 'Workspace created');
  if (pending) return res.status(202).json({ pending: true, message: 'Your account was created and is waiting for administrator approval.' });
  res.status(201).json({ token: signToken(user), user });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  // same message for unknown email / wrong password
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, 'Invalid email or password');
  if (user.status === 'suspended') throw new HttpError(403, 'Your account has been suspended. Please contact the administrator.');
  if (user.status === 'pending') throw new HttpError(403, 'Your account is waiting for administrator approval.');
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(user), user });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: req.user });
});

export const getSettings = asyncHandler(async (req, res) => {
  res.json({ user: req.user });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const { name, newPassword, currentPassword, ...settings } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (name) user.name = name;
  for (const [k, v] of Object.entries(settings)) if (v !== undefined) user.settings[k] = v;
  if (newPassword) {
    if (!currentPassword || !(await bcrypt.compare(currentPassword, user.passwordHash))) throw new HttpError(400, 'Current password is incorrect');
    user.passwordHash = await bcrypt.hash(newPassword, 12);
  }
  await user.save();
  await logActivity(user._id, 'settings.updated', 'Settings updated');
  res.json({ user });
});

export const notifications = asyncHandler(async (req, res) => {
  const { ActivityLog } = await import('../models/index.js');
  const items = await ActivityLog.find({ userId: req.user._id, type: { $in: ['campaign.completed', 'campaign.failed', 'campaign.paused', 'email.bounced', 'email.complaint'] } }).sort({ createdAt: -1 }).limit(15).lean();
  const running = await Campaign.countDocuments({ userId: req.user._id, status: 'running' });
  res.json({ data: items, running });
});
