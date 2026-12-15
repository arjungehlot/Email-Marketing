import { EmailTemplate } from '../models/index.js';

// Email-safe layout: tables, inline styles, 600px container, no external CSS/JS.
const layout = ({ preheader = '', heading, paragraphs, cta, ctaUrl = 'https://example.com', accent = '#2563EB' }) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${heading}</title></head>
<body style="margin:0;padding:0;background:#F8FAFC;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAFC;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px;">
<tr><td style="padding:28px 32px 8px;font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;color:${accent};">{{companyName}}</td></tr>
<tr><td style="padding:8px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:30px;font-weight:bold;color:#0F172A;">${heading}</td></tr>
<tr><td style="padding:12px 32px 8px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#334155;">
${paragraphs.map((p) => `<p style="margin:0 0 14px;">${p}</p>`).join('\n')}
</td></tr>
${cta ? `<tr><td style="padding:8px 32px 28px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${accent};border-radius:8px;"><a href="${ctaUrl}" style="display:inline-block;padding:12px 22px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;">${cta}</a></td></tr></table></td></tr>` : '<tr><td style="height:20px"></td></tr>'}
</table></td></tr></table></body></html>`;

export const DEFAULT_TEMPLATES = [
  {
    name: 'Business Introduction', category: 'Outreach', subject: 'Introducing {{companyName}} to your team, {{firstName}}',
    htmlBody: layout({ preheader: 'A quick introduction', heading: 'Hello {{firstName}}, nice to meet you', paragraphs: ["I'm reaching out to introduce our company and how we help businesses like yours save time and grow.", 'We would love to learn more about what you are working on and see whether there is a fit.', 'Best regards,<br>The Team'], cta: 'Learn more' }),
    textBody: "Hello {{firstName}},\n\nI'm reaching out to introduce our company and how we help businesses like yours.\n\nBest regards,\nThe Team",
  },
  {
    name: 'Follow-up Email', category: 'Outreach', subject: 'Following up, {{firstName}}',
    htmlBody: layout({ preheader: 'Just checking in', heading: 'Just following up', paragraphs: ['Hi {{firstName}},', "I wanted to follow up on my previous message in case it got buried. I'd be glad to answer any questions.", 'Would you have 15 minutes this week for a quick call?'], cta: 'Pick a time' }),
    textBody: 'Hi {{firstName}},\n\nI wanted to follow up on my previous message. Would you have 15 minutes this week for a quick call?',
  },
  {
    name: 'Product Promotion', category: 'Promotion', subject: 'A special offer for {{firstName}}',
    htmlBody: layout({ preheader: 'Limited-time offer', heading: 'A special offer, just for you', paragraphs: ['Hi {{firstName}},', 'For a limited time you can enjoy an exclusive discount on our latest product. It is built to make your day easier.', 'This offer ends soon, so do not miss it.'], cta: 'Claim the offer', accent: '#16A34A' }),
    textBody: 'Hi {{firstName}},\n\nFor a limited time you can enjoy an exclusive discount on our latest product.',
  },
  {
    name: 'Meeting Request', category: 'Outreach', subject: 'Can we meet this week, {{firstName}}?',
    htmlBody: layout({ preheader: 'A short meeting request', heading: 'Could we schedule a short meeting?', paragraphs: ['Hi {{firstName}},', "I'd like to set up a 20-minute meeting to discuss how we can work together with {{companyName}}.", 'Please choose whichever time suits you best.'], cta: 'Choose a time' }),
    textBody: "Hi {{firstName}},\n\nI'd like to set up a 20-minute meeting to discuss how we can work together.",
  },
  {
    name: 'Newsletter', category: 'Newsletter', subject: 'Your monthly update',
    htmlBody: layout({ preheader: "What's new this month", heading: "What's new this month", paragraphs: ['Hi {{firstName}},', '<strong>Product news:</strong> we shipped several improvements based on your feedback.', '<strong>Tip of the month:</strong> save time by reusing your best templates.', '<strong>Coming soon:</strong> more integrations and reports.'], cta: 'Read the full update' }),
    textBody: "Hi {{firstName}},\n\nWhat's new this month: product news, a tip of the month and what's coming soon.",
  },
  {
    name: 'Welcome Email', category: 'Onboarding', subject: 'Welcome aboard, {{firstName}}!',
    htmlBody: layout({ preheader: "We're glad you're here", heading: 'Welcome, {{firstName}}!', paragraphs: ["Thank you for joining us. We're excited to have you.", 'Here is how to get started: complete your profile, explore the dashboard and reach out if you need help.'], cta: 'Get started', accent: '#7C3AED' }),
    textBody: "Welcome, {{firstName}}!\n\nThank you for joining us. Complete your profile, explore the dashboard and reach out if you need help.",
  },
];

export async function seedDefaultTemplates(userId) {
  const exists = await EmailTemplate.countDocuments({ userId, isDefault: true });
  if (exists) return 0;
  await EmailTemplate.insertMany(DEFAULT_TEMPLATES.map((t) => ({ ...t, userId, isDefault: true, status: 'active' })));
  return DEFAULT_TEMPLATES.length;
}
