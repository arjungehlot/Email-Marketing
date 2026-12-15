/** Starting text for a new "Write message" template. */
export const DEFAULT_VISUAL =
  '<p>Hello {{firstName}},</p><p>Write your message here. Select any text to make it bold, change its size or colour, or turn it into a link.</p><p>Best regards,<br>The Team</p>';

/** Wraps the visual editor's content in an email-safe layout (tables + inline styles, 600px card). */
export function wrapVisual(fragment) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F8FAFC;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAFC;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px;"><tr><td style="padding:28px 32px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#334155;">
${fragment}
</td></tr></table>
</td></tr></table>
</body></html>`;
}
