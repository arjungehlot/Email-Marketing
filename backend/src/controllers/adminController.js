import bcrypt from 'bcryptjs';
import fs from 'node:fs/promises';
import { User, Contact, ContactList, EmailTemplate, Campaign, EmailJob, EmailLog, EmailAccount, Suppression, ActivityLog, logActivity, getPlatform, SystemSetting } from '../models/index.js';
import { HttpError, asyncHandler, parsePagination, pageMeta, escapeRegex, parseSort } from '../utils/helpers.js';
import { MODULE_KEYS, MODULES } from '../utils/modules.js';
import { seedDefaultTemplates } from '../utils/defaultTemplates.js';
import { userDir } from '../services/attachments/attachmentService.js';

const sameId = (a, b) => String(a) === String(b);
const norm = (u) => ({ ...u, status: u.status || 'active', permissions: u.role === 'superadmin' ? MODULE_KEYS : u.permissions ?? MODULE_KEYS });
const statusFilter = (s) => (s === 'active' ? { $or: [{ status: 'active' }, { status: { $exists: false } }] } : { status: s });

async function usageFor(ids) {
  const group = (Model, match = {}) => Model.aggregate([{ $match: { userId: { $in: ids }, ...match } }, { $group: { _id: '$userId', n: { $sum: 1 } } }]);
  const [contacts, campaigns, sent] = await Promise.all([group(Contact), group(Campaign), group(EmailLog, { sentAt: { $ne: null } })]);
  const m = (rows) => new Map(rows.map((r) => [String(r._id), r.n]));
  const [c, k, s] = [m(contacts), m(campaigns), m(sent)];
  return (id) => ({ contacts: c.get(String(id)) || 0, campaigns: k.get(String(id)) || 0, sent: s.get(String(id)) || 0 });
}

const otherActiveSuperAdmins = (excludeId) => User.countDocuments({ role: 'superadmin', status: { $ne: 'suspended' }, _id: { $ne: excludeId } });

export const meta = asyncHandler(async (_req, res) => res.json({ modules: MODULES }));

export const overview = asyncHandler(async (req, res) => {
  const tz = req.user.settings?.defaultTimeZone || 'UTC';
  const since = new Date(Date.now() - 29 * 86400_000);
  since.setHours(0, 0, 0, 0);
  const [byStatus, superAdmins, signups, recent, pending, emailsSent, campaigns, contacts, activity] = await Promise.all([
    User.aggregate([{ $group: { _id: { $ifNull: ['$status', 'active'] }, n: { $sum: 1 } } }]),
    User.countDocuments({ role: 'superadmin' }),
    User.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: tz } }, n: { $sum: 1 } } }]),
    User.find().sort({ createdAt: -1 }).limit(6).lean(),
    User.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(8).lean(),
    EmailLog.countDocuments({ sentAt: { $ne: null } }),
    Campaign.countDocuments(),
    Contact.countDocuments(),
    ActivityLog.find({ type: /^admin\./ }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);
  const counts = { active: 0, pending: 0, suspended: 0, ...Object.fromEntries(byStatus.map((r) => [r._id, r.n])) };
  const map = new Map(signups.map((r) => [r._id, r.n]));
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000);
    const key = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    days.push({ date: key, users: map.get(key) || 0 });
  }
  res.json({
    totals: { users: counts.active + counts.pending + counts.suspended, ...counts, superAdmins, emailsSent, campaigns, contacts },
    signups: days,
    recentUsers: recent.map(norm),
    pendingUsers: pending.map(norm),
    activity,
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 15 });
  const filter = {};
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(req.query.search), 'i');
    filter.$and = [{ $or: [{ name: rx }, { email: rx }] }];
  }
  if (req.query.status) Object.assign(filter, statusFilter(req.query.status));
  if (req.query.role) filter.role = req.query.role === 'user' ? { $in: ['user', 'admin'] } : req.query.role;
  const sort = parseSort(req.query, ['createdAt', 'name', 'email', 'lastLoginAt'], { createdAt: -1 });
  const [users, total, byStatus] = await Promise.all([
    User.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
    User.aggregate([{ $group: { _id: { $ifNull: ['$status', 'active'] }, n: { $sum: 1 } } }]),
  ]);
  const usage = await usageFor(users.map((u) => u._id));
  const counts = { active: 0, pending: 0, suspended: 0, ...Object.fromEntries(byStatus.map((r) => [r._id, r.n])) };
  res.json({ data: users.map((u) => ({ ...norm(u), usage: usage(u._id) })), counts: { ...counts, all: counts.active + counts.pending + counts.suspended }, pagination: pageMeta(page, limit, total) });
});

export const getUser = asyncHandler(async (req, res) => {
  const u = await User.findById(req.params.id).lean();
  if (!u) throw new HttpError(404, 'User not found');
  const [usage, accounts, activity] = await Promise.all([usageFor([u._id]), EmailAccount.countDocuments({ userId: u._id }), ActivityLog.find({ userId: u._id }).sort({ createdAt: -1 }).limit(8).lean()]);
  res.json({ data: { ...norm(u), usage: { ...usage(u._id), emailAccounts: accounts } }, activity });
});

export const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, status, permissions } = req.body;
  if (await User.exists({ email })) throw new HttpError(409, 'An account with this email already exists');
  const user = await User.create({
    name, email, passwordHash: await bcrypt.hash(password, 12), role, status,
    permissions: role === 'superadmin' ? [...MODULE_KEYS] : permissions, createdBy: req.user._id, settings: { workspaceName: `${name.split(' ')[0]}'s Workspace` },
  });
  await seedDefaultTemplates(user._id);
  await logActivity(req.user._id, 'admin.user_created', `${req.user.email} created ${role === 'superadmin' ? 'super admin' : 'user'} ${email}`, { entityType: 'User', entityId: user._id });
  res.status(201).json({ data: norm(user.toObject()) });
});

export const updateUser = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new HttpError(404, 'User not found');
  const b = req.body;
  const self = sameId(target._id, req.user._id);
  const losesPower = (b.role && b.role !== 'superadmin') || (b.status && b.status !== 'active');
  if (target.role === 'superadmin' && losesPower) {
    if (self) throw new HttpError(400, 'You cannot demote or suspend your own account.');
    if (!(await otherActiveSuperAdmins(target._id))) throw new HttpError(409, 'At least one active super admin must remain.');
  }
  if (b.email && b.email !== target.email && (await User.exists({ email: b.email, _id: { $ne: target._id } }))) throw new HttpError(409, 'Another account already uses this email');
  const before = { status: target.status, role: target.role };
  for (const k of ['name', 'email', 'role', 'status', 'permissions']) if (b[k] !== undefined) target[k] = b[k];
  if (target.role === 'superadmin') target.permissions = [...MODULE_KEYS];
  await target.save();
  const what = [];
  if (b.status && b.status !== (before.status || 'active')) what.push(`status → ${b.status}`);
  if (b.role && b.role !== before.role) what.push(`role → ${b.role}`);
  if (b.permissions) what.push('access updated');
  await logActivity(req.user._id, 'admin.user_updated', `${req.user.email} updated ${target.email}${what.length ? ` (${what.join(', ')})` : ''}`, { entityType: 'User', entityId: target._id });
  res.json({ data: norm(target.toObject()) });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new HttpError(404, 'User not found');
  target.passwordHash = await bcrypt.hash(req.body.password, 12);
  target.passwordChangedAt = new Date(); // signs the user out everywhere
  await target.save();
  await logActivity(req.user._id, 'admin.password_reset', `${req.user.email} reset the password of ${target.email}`, { entityType: 'User', entityId: target._id });
  res.json({ message: 'Password updated. The user has been signed out.' });
});

export const deleteUser = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new HttpError(404, 'User not found');
  if (sameId(target._id, req.user._id)) throw new HttpError(400, 'You cannot delete your own account.');
  if (req.body.confirmEmail !== target.email) throw new HttpError(400, "Type the user's email address to confirm the deletion.");
  if (target.role === 'superadmin' && !(await otherActiveSuperAdmins(target._id))) throw new HttpError(409, 'At least one active super admin must remain.');
  const userId = target._id;
  // remove everything the user owns; queued jobs of deleted campaigns are skipped by the worker
  await Promise.all([Contact, ContactList, EmailTemplate, Campaign, EmailJob, EmailLog, EmailAccount, Suppression, ActivityLog].map((M) => M.deleteMany({ userId })));
  await fs.rm(userDir(userId), { recursive: true, force: true });
  await User.deleteOne({ _id: userId });
  await logActivity(req.user._id, 'admin.user_deleted', `${req.user.email} deleted ${target.email} and all of their data`);
  res.json({ message: 'User and all of their data were deleted' });
});

export const getPlatformSettings = asyncHandler(async (_req, res) => res.json({ data: await getPlatform(), modules: MODULES }));

export const updatePlatformSettings = asyncHandler(async (req, res) => {
  await getPlatform();
  const data = await SystemSetting.findOneAndUpdate({ key: 'platform' }, { $set: req.body }, { new: true });
  await logActivity(req.user._id, 'admin.settings_updated', `${req.user.email} updated sign-up and default access settings`);
  res.json({ data });
});
