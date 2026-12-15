import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { startWorker } from './workers/emailWorker.js';
import mongoose from 'mongoose';

await connectDB();
if (env.SUPERADMIN_EMAIL && env.SUPERADMIN_PASSWORD) {
  // optional bootstrap from .env: creates the super admin if missing, never overwrites an existing password
  const { ensureSuperAdmin } = await import('./services/admin/superAdminService.js');
  const r = await ensureSuperAdmin({ email: env.SUPERADMIN_EMAIL, password: env.SUPERADMIN_PASSWORD, name: env.SUPERADMIN_NAME });
  if (r.action !== 'unchanged') logger.info(`Super admin ${env.SUPERADMIN_EMAIL}: ${r.action}`);
}
const app = createApp();
const server = app.listen(env.PORT, () => logger.info(`MailConnect API listening on :${env.PORT} (${env.NODE_ENV}${env.EMAIL_DEMO_MODE ? ', DEMO MODE available' : ''})`));

let worker;
if (env.RUN_WORKER_IN_API) worker = startWorker(); // in production run `npm run worker` as a separate process instead

let closing = false;
const shutdown = async (sig) => {
  if (closing) return;
  closing = true;
  logger.info({ sig }, 'Shutting down');
  setTimeout(() => process.exit(1), 15_000).unref(); // never hang the container on stop
  server.close();
  await worker?.stop();
  await mongoose.disconnect();
  process.exit(0);
};
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => shutdown(s));
process.on('unhandledRejection', (e) => logger.error({ err: String(e) }, 'unhandledRejection'));
process.on('uncaughtException', (e) => { logger.fatal({ err: e.message, stack: e.stack }, 'uncaughtException'); shutdown('uncaughtException'); });
