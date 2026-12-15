import bcrypt from 'bcryptjs';
import { User } from '../../models/index.js';
import { MODULE_KEYS } from '../../utils/modules.js';
import { seedDefaultTemplates } from '../../utils/defaultTemplates.js';

/**
 * Makes sure a super admin account exists.
 * - missing user  -> created
 * - existing user -> promoted to super admin (password is only replaced when `reset` is true)
 */
export async function ensureSuperAdmin({ email, password, name = 'Super Admin', reset = false }) {
  const e = String(email).trim().toLowerCase();
  let user = await User.findOne({ email: e }).select('+passwordHash');
  if (!user) {
    user = await User.create({ name, email: e, passwordHash: await bcrypt.hash(password, 12), role: 'superadmin', status: 'active', permissions: [...MODULE_KEYS], settings: { workspaceName: 'Super Admin' } });
    await seedDefaultTemplates(user._id);
    return { action: 'created', user };
  }
  const changes = [];
  if (user.role !== 'superadmin') { user.role = 'superadmin'; changes.push('promoted to super admin'); }
  if (user.status !== 'active') { user.status = 'active'; changes.push('activated'); }
  if (reset) { user.passwordHash = await bcrypt.hash(password, 12); user.passwordChangedAt = new Date(); changes.push('password reset'); }
  if (changes.length) await user.save();
  return { action: changes.length ? changes.join(', ') : 'unchanged', user };
}
