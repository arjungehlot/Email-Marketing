import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { HttpError, asyncHandler } from '../utils/helpers.js';
import { MODULE_KEYS } from '../utils/modules.js';

export const signToken = (user) => jwt.sign({ sub: String(user._id), role: user.role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Authentication required');
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }
  const user = await User.findById(payload.sub);
  if (!user) throw new HttpError(401, 'User no longer exists');
  if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) throw new HttpError(401, 'Your password was changed. Please sign in again.');
  if (user.status === 'suspended') throw new HttpError(403, 'Your account has been suspended. Please contact the administrator.');
  if (user.status === 'pending') throw new HttpError(403, 'Your account is waiting for administrator approval.');
  req.user = user;
  next();
});

export const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(new HttpError(403, 'You do not have permission to do this'));

export const requireSuperAdmin = (req, _res, next) => (req.user?.role === 'superadmin' ? next() : next(new HttpError(403, 'Super admin access required')));

export const hasModule = (user, mod) => user?.role === 'superadmin' || (user?.permissions ?? MODULE_KEYS).includes(mod);

/** Allows the request when the user may use ANY of the given modules. */
export const requireModule = (...mods) => (req, _res, next) =>
  mods.some((m) => hasModule(req.user, m)) ? next() : next(new HttpError(403, 'You do not have access to this feature. Please ask your administrator.'));
