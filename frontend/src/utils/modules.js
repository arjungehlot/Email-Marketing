/** Features a super admin can switch on/off per user (keep in sync with backend/src/utils/modules.js). */
export const MODULES = [
  { key: 'contacts', label: 'Contacts', group: 'Workspace', description: 'Add, import and export contacts' },
  { key: 'lists', label: 'Contact Lists', group: 'Workspace', description: 'Organise contacts into lists' },
  { key: 'templates', label: 'Email Templates', group: 'Workspace', description: 'Create and edit templates and attachments' },
  { key: 'campaigns', label: 'Campaigns', group: 'Workspace', description: 'Create, schedule and send campaigns' },
  { key: 'scheduled', label: 'Scheduled Emails', group: 'Workspace', description: 'See the queue of upcoming emails' },
  { key: 'activity', label: 'Email Activity', group: 'Workspace', description: 'Delivery logs and event history' },
  { key: 'analytics', label: 'Analytics', group: 'Workspace', description: 'Performance reports' },
  { key: 'emailAccounts', label: 'Email Accounts', group: 'Configuration', description: 'Connect SMTP, SES or SendGrid' },
  { key: 'timezones', label: 'Time Zone Settings', group: 'Configuration', description: 'Time zone tools' },
  { key: 'suppression', label: 'Suppression & Unsubscribes', group: 'Configuration', description: 'Blocked and unsubscribed addresses' },
  { key: 'settings', label: 'General Settings', group: 'Configuration', description: 'Workspace settings and SMTP connection' },
];
export const MODULE_KEYS = MODULES.map((m) => m.key);
export const PRESETS = [
  { id: 'full', label: 'Full access', keys: MODULE_KEYS },
  { id: 'sender', label: 'Campaign sender', keys: ['contacts', 'lists', 'templates', 'campaigns', 'scheduled', 'activity', 'analytics'] },
  { id: 'minimal', label: 'Contacts only', keys: ['contacts', 'lists'] },
  { id: 'none', label: 'No access', keys: [] },
];

export const generatePassword = (len = 12) => {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#$%&*?'];
  const all = sets.join('');
  const rnd = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const chars = sets.map((s) => s[rnd(s.length)]);
  while (chars.length < len) chars.push(all[rnd(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = rnd(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
};
