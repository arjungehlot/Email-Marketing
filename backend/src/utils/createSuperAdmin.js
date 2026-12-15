import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { ensureSuperAdmin } from '../services/admin/superAdminService.js';

// Usage:  npm run create-superadmin -- <email> <password> [--reset]
//    or:  set SUPERADMIN_EMAIL / SUPERADMIN_PASSWORD in .env and run  npm run create-superadmin
const args = process.argv.slice(2);
const reset = args.includes('--reset');
const [argEmail, argPassword] = args.filter((a) => !a.startsWith('--'));
const email = argEmail || process.env.SUPERADMIN_EMAIL;
const password = argPassword || process.env.SUPERADMIN_PASSWORD;

if (!email || !password) {
  console.error('Usage: npm run create-superadmin -- <email> <password> [--reset]');
  process.exit(1);
}
if (!/^\S+@\S+\.\S+$/.test(email)) { console.error('That does not look like a valid email address.'); process.exit(1); }
if (password.length < 8) { console.error('Password must be at least 8 characters.'); process.exit(1); }

await connectDB();
const { action, user } = await ensureSuperAdmin({ email, password, name: process.env.SUPERADMIN_NAME || 'Super Admin', reset });
console.log(`Super admin ${user.email}: ${action}.${action === 'unchanged' || action.startsWith('promoted') ? ' (existing password kept - add --reset to set the new one)' : ''}`);
await mongoose.disconnect();
