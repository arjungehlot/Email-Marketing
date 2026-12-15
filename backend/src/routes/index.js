import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth, requireModule, requireSuperAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as v from '../validators/index.js';
import * as auth from '../controllers/authController.js';
import * as contacts from '../controllers/contactController.js';
import * as lists from '../controllers/listController.js';
import * as templates from '../controllers/templateController.js';
import * as attachments from '../controllers/attachmentController.js';
import * as campaigns from '../controllers/campaignController.js';
import * as accounts from '../controllers/emailAccountController.js';
import * as stats from '../controllers/analyticsController.js';
import * as logs from '../controllers/logController.js';
import * as tz from '../controllers/timezoneController.js';
import * as admin from '../controllers/adminController.js';

const router = Router();
const id = validate(v.idParam, 'params');
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts, try again later' } });

// ---- AUTH
router.post('/auth/register', authLimiter, validate(v.registerSchema), auth.register);
router.post('/auth/login', authLimiter, validate(v.loginSchema), auth.login);
router.get('/auth/config', auth.publicConfig);

// everything below requires a valid JWT
router.use(requireAuth);
router.get('/auth/me', auth.me);
router.get('/settings', auth.getSettings);
router.put('/settings', validate(v.settingsSchema), auth.updateSettings);
router.get('/notifications', auth.notifications);

// ---- SUPER ADMIN (users, access and platform settings)
const adminRouter = Router();
adminRouter.use(requireSuperAdmin);
adminRouter.get('/meta', admin.meta);
adminRouter.get('/overview', admin.overview);
adminRouter.get('/users', admin.listUsers);
adminRouter.post('/users', validate(v.adminCreateUserSchema), admin.createUser);
adminRouter.get('/users/:id', id, admin.getUser);
adminRouter.put('/users/:id', id, validate(v.adminUpdateUserSchema), admin.updateUser);
adminRouter.post('/users/:id/reset-password', id, validate(v.adminResetPasswordSchema), admin.resetPassword);
adminRouter.delete('/users/:id', id, validate(v.adminDeleteUserSchema), admin.deleteUser);
adminRouter.get('/settings', admin.getPlatformSettings);
adminRouter.put('/settings', validate(v.platformSettingsSchema), admin.updatePlatformSettings);
router.use('/admin', adminRouter);

// ---- ACCESS CONTROL: each feature can be switched off per user by the super admin.
// Read-only lookups also stay open to features that need them (e.g. the campaign wizard reads lists and templates).
const isRead = (req) => req.method === 'GET' || req.method === 'HEAD';
const gate = (own, readAlso = []) => (req, res, next) => requireModule(own, ...(isRead(req) ? readAlso : []))(req, res, next);
router.use('/contacts', gate('contacts', ['lists', 'campaigns']));
router.use('/lists', gate('lists', ['campaigns']));
router.use('/templates', gate('templates', ['campaigns']));
router.use('/attachments', requireModule('templates', 'campaigns'));
router.use('/campaigns', gate('campaigns'));
router.use('/scheduled-emails', gate('scheduled'));
router.use('/email-accounts', (req, res, next) => (isRead(req) ? requireModule('emailAccounts', 'settings', 'campaigns', 'templates') : requireModule('emailAccounts', 'settings'))(req, res, next));
router.use('/analytics', gate('analytics'));
router.use('/logs', gate('activity'));
router.use('/suppressions', gate('suppression'));
router.use('/audit', gate('suppression'));
router.use('/timezones', requireModule('timezones', 'campaigns', 'settings', 'contacts'));

// ---- CONTACTS
router.get('/contacts', contacts.listContacts);
router.get('/contacts/tags', contacts.tagsList);
router.get('/contacts/export', contacts.exportContacts);
router.get('/contacts/template', contacts.contactTemplate);
router.post('/contacts/import/preview', contacts.upload.single('file'), contacts.importPreview);
router.post('/contacts/import', contacts.upload.single('file'), contacts.importContacts);
router.post('/contacts/bulk', validate(v.bulkContactSchema), contacts.bulkAction);
router.post('/contacts', validate(v.contactSchema), contacts.createContact);
router.put('/contacts/:id', id, validate(v.contactUpdateSchema), contacts.updateContact);
router.delete('/contacts/:id', id, contacts.deleteContact);

// ---- LISTS
router.get('/lists', lists.listLists);
router.post('/lists', validate(v.listSchema), lists.createList);
router.put('/lists/:id', id, validate(v.listSchema), lists.updateList);
router.delete('/lists/:id', id, lists.deleteList);
router.get('/lists/:id/members', id, lists.listMembers);
router.post('/lists/:id/members', id, validate(v.membersSchema), lists.addMembers);
router.delete('/lists/:id/members', id, validate(v.membersSchema), lists.removeMembers);

// ---- TEMPLATES
router.post('/attachments', attachments.upload.single('file'), attachments.uploadAttachment);
router.get('/attachments/:storedName', attachments.getAttachment);
router.delete('/attachments/:storedName', attachments.deleteAttachment);
router.get('/templates', templates.listTemplates);
router.post('/templates/preview', templates.previewTemplate);
router.post('/templates', validate(v.templateSchema), templates.createTemplate);
router.get('/templates/:id', id, templates.getTemplate);
router.put('/templates/:id', id, validate(v.templateSchema.partial()), templates.updateTemplate);
router.delete('/templates/:id', id, templates.deleteTemplate);
router.post('/templates/:id/duplicate', id, templates.duplicateTemplate);
router.post('/templates/:id/test', id, validate(v.testSendSchema), templates.sendTest);

// ---- CAMPAIGNS
router.get('/campaigns', campaigns.listCampaigns);
router.post('/campaigns/preview-schedule', validate(v.previewSchema), campaigns.preview);
router.post('/campaigns/estimate', validate(v.previewSchema), campaigns.estimate);
router.get('/scheduled-emails', campaigns.scheduledEmails);
router.post('/campaigns', validate(v.campaignSchema), campaigns.createCampaign);
router.get('/campaigns/:id', id, campaigns.getCampaign);
router.put('/campaigns/:id', id, validate(v.campaignUpdateSchema), campaigns.updateCampaign);
router.delete('/campaigns/:id', id, campaigns.deleteCampaign);
router.post('/campaigns/:id/duplicate', id, campaigns.duplicateCampaign);
router.post('/campaigns/:id/start', id, validate(v.launchSchema), campaigns.start);
router.post('/campaigns/:id/pause', id, campaigns.pause);
router.post('/campaigns/:id/resume', id, campaigns.resume);
router.post('/campaigns/:id/cancel', id, campaigns.cancel);
router.post('/campaigns/:id/retry-failed', id, campaigns.retry);
router.get('/campaigns/:id/logs', id, campaigns.campaignLogs);

// ---- EMAIL ACCOUNTS
router.get('/email-accounts', accounts.listAccounts);
router.post('/email-accounts/test', validate(v.emailAccountUpdateSchema.extend({ id: v.idParam.shape.id.optional() })), accounts.testConnection);
router.post('/email-accounts/connect', validate(v.emailAccountUpdateSchema.extend({ id: v.idParam.shape.id.optional() })), accounts.connectAccount);
router.post('/email-accounts', validate(v.emailAccountSchema), accounts.createAccount);
router.put('/email-accounts/:id', id, validate(v.emailAccountUpdateSchema), accounts.updateAccount);
router.delete('/email-accounts/:id', id, accounts.deleteAccount);
router.post('/email-accounts/:id/default', id, accounts.setDefault);
router.post('/email-accounts/:id/test-email', id, accounts.sendTestEmail);
router.post('/email-accounts/:id/verify-domain', id, accounts.verifySenderDomain);

// ---- ANALYTICS / DASHBOARD / LOGS
router.get('/analytics', stats.analytics);
router.get('/dashboard', stats.dashboard);
router.get('/logs', logs.listLogs);
router.get('/logs/export', logs.exportLogs);
router.get('/logs/:id', id, logs.getLog);
router.post('/logs/:id/retry', id, logs.retryLog);

// ---- SUPPRESSION & AUDIT
router.get('/suppressions', logs.listSuppressions);
router.get('/suppressions/export', logs.exportSuppressions);
router.post('/suppressions', validate(v.suppressionAddSchema), logs.addSuppressions);
router.delete('/suppressions/:id', id, logs.removeSuppression);
router.get('/audit', logs.auditLog);

// ---- TIME ZONES
router.get('/timezones', tz.getTimezones);
router.post('/timezones/convert', validate(v.tzConvertSchema), tz.convertTime);
router.post('/timezones/validate', validate(v.tzValidateSchema), tz.validateTime);

export default router;
