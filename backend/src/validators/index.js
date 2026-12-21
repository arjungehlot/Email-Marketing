import { z } from 'zod';
import { isValidZone } from '../services/timezone/timezoneService.js';
import { MODULE_KEYS } from '../utils/modules.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const tz = z.string().refine(isValidZone, 'Invalid IANA time zone');
const optTz = z.union([tz, z.literal('')]).optional();
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const idParam = z.object({ id: objectId });

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});
export const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

export const contactSchema = z.object({
  firstName: z.string().trim().max(100).optional().default(''),
  lastName: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().toLowerCase().email().max(254),
  company: z.string().trim().max(160).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  country: z.string().trim().max(80).optional().default(''),
  tags: z.array(z.string().trim().min(1).max(50)).max(50).optional().default([]),
  customFields: z.record(z.string().max(500)).optional().default({}),
  timeZone: optTz.default(''),
  lists: z.array(objectId).optional().default([]),
  consentGranted: z.boolean().optional().default(false), // must be true to receive marketing
  consentSource: z.string().trim().max(200).optional().default('manual entry'),
});
export const contactUpdateSchema = contactSchema.partial().extend({
  subscriptionStatus: z.enum(['subscribed', 'unsubscribed']).optional(),
});

export const bulkContactSchema = z.object({
  ids: z.array(objectId).min(1).max(5000).optional(),
  // "select all N matching" - the same filters the Contacts page uses, applied on the server
  filter: z.object({ search: z.string().max(200).optional(), listId: objectId.optional(), tag: z.string().max(100).optional(), status: z.string().max(30).optional(), consent: z.string().max(30).optional(), timeZone: z.string().max(100).optional() }).optional(),
  action: z.enum(['addTags', 'removeTags', 'setTimeZone', 'addToList', 'removeFromList', 'delete']),
  tags: z.array(z.string().trim().min(1).max(50)).optional(),
  timeZone: tz.optional(),
  listId: objectId.optional(),
}).refine((b) => b.ids?.length || b.filter, { message: 'Select at least one contact' });

export const listSchema = z.object({ name: z.string().trim().min(1).max(120), description: z.string().max(500).optional().default('') });
export const membersSchema = z.object({ contactIds: z.array(objectId).min(1).max(5000) });

export const templateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  subject: z.string().trim().max(300).optional().default(''),
  htmlBody: z.string().max(500_000).optional().default(''),
  textBody: z.string().max(200_000).optional().default(''),
  editorMode: z.enum(['visual', 'html']).optional().default('html'),
  visualBody: z.string().max(500_000).optional().default(''),
  attachments: z.array(z.object({ filename: z.string().max(200), storedName: z.string().max(60) })).max(10).optional(),
  category: z.string().trim().max(60).optional().default('General'),
  status: z.enum(['draft', 'active']).optional().default('active'),
});
export const testSendSchema = z.object({ to: z.string().trim().email(), accountId: objectId.optional(), subject: z.string().max(300).optional(), htmlBody: z.string().max(500_000).optional(), textBody: z.string().max(200_000).optional(), attachments: z.array(z.object({ filename: z.string().max(200), storedName: z.string().max(60) })).max(10).optional() });

const campaignBase = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().max(1000).optional().default(''),
  category: z.string().max(60).optional().default('General'),
  recipientLists: z.array(objectId).optional().default([]),
  filters: z
    .object({ tags: z.array(z.string()).optional().default([]), excludeTags: z.array(z.string()).optional().default([]), timeZones: z.array(tz).optional().default([]) })
    .optional()
    .default({}),
  recipientLimit: z.coerce.number().int().min(0).max(1_000_000).optional().default(0),
  skipPreviouslyEmailed: z.boolean().optional().default(false),
  templateId: objectId.optional().nullable(),
  accountId: objectId.optional().nullable(),
  subject: z.string().trim().max(300).optional().default(''),
  htmlBody: z.string().max(500_000).optional().default(''),
  textBody: z.string().max(200_000).optional().default(''),
  attachments: z.array(z.object({ filename: z.string().max(200), storedName: z.string().max(60) })).max(10).optional(),
  sendMode: z.enum(['now', 'scheduled']).optional().default('scheduled'),
  schedulingMode: z.enum(['campaign_timezone', 'recipient_timezone']).optional().default('campaign_timezone'),
  campaignTimeZone: tz.optional().default('UTC'),
  startDate: ymd.optional(),
  startTime: hhmm.optional(),
  localSendTime: hhmm.optional(),
  batchSize: z.coerce.number().int().min(1).max(10000).optional().default(20),
  batchIntervalMinutes: z.coerce.number().int().min(0).max(1440).optional().default(15),
  dailyLimit: z.coerce.number().int().min(1).max(1_000_000).optional().default(200),
  allowedDays: z.array(z.number().int().min(1).max(7)).min(1).optional().default([1, 2, 3, 4, 5, 6, 7]),
  allowedStartTime: hhmm.optional().default('00:00'),
  allowedEndTime: hhmm.optional().default('23:59'),
  repeat: z
    .object({ enabled: z.boolean().default(false), everyDays: z.coerce.number().int().min(1).max(365).default(7), times: z.coerce.number().int().min(1).max(52).default(1) })
    .optional()
    .default({}),
});
export const campaignSchema = campaignBase;
export const campaignUpdateSchema = campaignBase.partial();
export const launchSchema = z.object({ mode: z.enum(['now', 'schedule']).default('schedule') });
export const previewSchema = campaignBase.partial({ name: true });

export const emailAccountSchema = z.object({
  name: z.string().trim().min(1).max(100),
  provider: z.enum(['smtp', 'ses', 'sendgrid', 'demo']),
  host: z.string().trim().max(200).optional(),
  port: z.coerce.number().int().min(1).max(65535).optional(),
  secure: z.boolean().optional().default(false),
  region: z.string().trim().max(40).optional(),
  username: z.string().trim().max(300).optional(),
  secret: z.string().max(1000).optional(), // password / API key / SES secret key. Write-only.
  senderName: z.string().trim().max(120).optional().default(''),
  senderEmail: z.string().trim().toLowerCase().email(),
  replyTo: z.union([z.string().trim().toLowerCase().email(), z.literal('')]).optional().default(''),
  dailyLimit: z.coerce.number().int().min(0).max(10_000_000).optional().default(500),
  enabled: z.boolean().optional().default(true),
});
export const emailAccountUpdateSchema = emailAccountSchema.partial();

export const tzConvertSchema = z.object({ date: ymd, time: hhmm, timeZone: tz, toTimeZones: z.array(tz).max(20).optional().default([]) });
export const tzValidateSchema = z.object({ date: ymd, time: hhmm, timeZone: tz });

export const suppressionAddSchema = z.object({ emails: z.array(z.string().trim().toLowerCase().email()).min(1).max(5000), reason: z.enum(['manual', 'unsubscribe']).default('manual') });

export const settingsSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  workspaceName: z.string().trim().min(1).max(100).optional(),
  companyName: z.string().trim().max(160).optional(),
  companyAddress: z.string().trim().max(400).optional(),
  defaultTimeZone: tz.optional(),
  trackOpens: z.boolean().optional(),
  trackClicks: z.boolean().optional(),
  defaultDailyLimit: z.coerce.number().int().min(1).max(1_000_000).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

// ---- SUPER ADMIN
const permissions = z.array(z.enum(MODULE_KEYS)).max(MODULE_KEYS.length);
const strongPassword = z.string().min(8, 'Password must be at least 8 characters').max(128);
export const adminCreateUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  password: strongPassword,
  role: z.enum(['user', 'superadmin']).optional().default('user'),
  status: z.enum(['active', 'suspended']).optional().default('active'),
  permissions: permissions.optional().default([...MODULE_KEYS]),
});
export const adminUpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email().max(254).optional(),
  role: z.enum(['user', 'superadmin']).optional(),
  status: z.enum(['active', 'pending', 'suspended']).optional(),
  permissions: permissions.optional(),
});
export const adminResetPasswordSchema = z.object({ password: strongPassword });
export const adminDeleteUserSchema = z.object({ confirmEmail: z.string().trim().toLowerCase() });
export const platformSettingsSchema = z.object({ allowRegistration: z.boolean().optional(), requireApproval: z.boolean().optional(), defaultPermissions: permissions.optional() });
