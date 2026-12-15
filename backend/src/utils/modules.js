/** Features a super admin can switch on/off per user. The dashboard and the user's own profile are always available. */
export const MODULES = [
  { key: 'contacts', label: 'Contacts', group: 'Workspace', description: 'Add, import and export contacts' },
  { key: 'lists', label: 'Contact Lists', group: 'Workspace', description: 'Organise contacts into lists' },
  { key: 'templates', label: 'Email Templates', group: 'Workspace', description: 'Create and edit email templates and attachments' },
  { key: 'campaigns', label: 'Campaigns', group: 'Workspace', description: 'Create, schedule and send campaigns' },
  { key: 'scheduled', label: 'Scheduled Emails', group: 'Workspace', description: 'See the queue of upcoming emails' },
  { key: 'activity', label: 'Email Activity', group: 'Workspace', description: 'Delivery logs and event history' },
  { key: 'analytics', label: 'Analytics', group: 'Workspace', description: 'Performance reports' },
  { key: 'emailAccounts', label: 'Email Accounts', group: 'Configuration', description: 'Connect SMTP, SES or SendGrid' },
  { key: 'timezones', label: 'Time Zone Settings', group: 'Configuration', description: 'Time zone tools' },
  { key: 'suppression', label: 'Suppression & Unsubscribes', group: 'Configuration', description: 'Manage blocked and unsubscribed addresses' },
  { key: 'settings', label: 'General Settings', group: 'Configuration', description: 'Workspace settings and SMTP connection' },
];
export const MODULE_KEYS = MODULES.map((m) => m.key);
