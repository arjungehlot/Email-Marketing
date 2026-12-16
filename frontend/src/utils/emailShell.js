/** Starting text for a new "Write message" template. */
export const DEFAULT_VISUAL =
  '<p>Hello {{firstName|there}},</p><p>Write your message here. Select any text to make it bold, change its size or colour, or turn it into a link.</p><p>Best regards,<br>Your name</p>';

/**
 * Wraps the visual editor's content as a plain, personal-looking email: no card, no background,
 * left aligned, like a message typed in Gmail. (The marker lets the server left-align the footer too.)
 */
export function wrapVisual(fragment) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;"><!--mf-plain-->
<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#222222;text-align:left;">
${fragment}
</div>
</body></html>`;
}
