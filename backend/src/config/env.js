import 'dotenv/config';
import { z } from 'zod';

const bool = (d) => z.preprocess((v) => (v === undefined ? d : String(v).toLowerCase() === 'true'), z.boolean());

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(5000),
  PUBLIC_API_URL: z.string().default('http://localhost:5000'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/mailflow'),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_KEY must be 64 hex characters'),
  LINK_SIGNING_SECRET: z.string().min(8),
  WEBHOOK_SECRET: z.string().min(8),
  RUN_WORKER_IN_API: bool(true),
  WORKER_CONCURRENCY: z.coerce.number().default(5),
  WORKER_RATE_PER_SECOND: z.coerce.number().default(10),
  JOB_MAX_ATTEMPTS: z.coerce.number().default(5),
  JOB_BACKOFF_MS: z.coerce.number().default(30000),
  EMAIL_DEMO_MODE: bool(false),
  MAX_UPLOAD_MB: z.coerce.number().default(10),
  MAX_ATTACHMENT_MB: z.coerce.number().default(5), // per file; total per email is capped at 8 MB
  SUPERADMIN_EMAIL: z.string().trim().toLowerCase().email().optional().or(z.literal('').transform(() => undefined)),
  SUPERADMIN_PASSWORD: z.string().min(8, 'SUPERADMIN_PASSWORD must be at least 8 characters').optional().or(z.literal('').transform(() => undefined)),
  SUPERADMIN_NAME: z.string().default('Super Admin'),
  UPLOAD_DIR: z.string().default('uploads'), // attachments are stored here, one folder per user
  MAX_IMPORT_ROWS: z.coerce.number().default(100000),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const i of parsed.error.issues) console.error(` - ${i.path.join('.')}: ${i.message}`);
  console.error('Copy .env.example to .env and fill in the values.');
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';

// Refuse to start in production with placeholder secrets or an unsafe public configuration.
if (isProd) {
  const problems = [];
  const weak = (v) => /change-me|changeme|secret|password/i.test(v) || v.length < 32;
  if (weak(env.JWT_SECRET)) problems.push('JWT_SECRET must be a random string of at least 32 characters');
  if (/^0+$/.test(env.ENCRYPTION_KEY)) problems.push('ENCRYPTION_KEY is still the all-zero placeholder');
  if (weak(env.LINK_SIGNING_SECRET)) problems.push('LINK_SIGNING_SECRET must be a random string of at least 32 characters');
  if (weak(env.WEBHOOK_SECRET)) problems.push('WEBHOOK_SECRET must be a random string of at least 32 characters');
  if (/localhost|127\.0\.0\.1/.test(env.PUBLIC_API_URL)) problems.push('PUBLIC_API_URL must be your public https URL (it is embedded in every tracking and unsubscribe link)');
  if (!/^https:\/\//.test(env.PUBLIC_API_URL)) problems.push('PUBLIC_API_URL must use https://');
  if (/localhost|127\.0\.0\.1/.test(env.CLIENT_URL)) problems.push('CLIENT_URL must be your real frontend origin');
  if (problems.length) {
    console.error('Unsafe production configuration:');
    for (const p of problems) console.error(` - ${p}`);
    process.exit(1);
  }
  if (env.EMAIL_DEMO_MODE) console.warn('WARNING: EMAIL_DEMO_MODE=true in production, the Demo provider delivers nothing.');
}

