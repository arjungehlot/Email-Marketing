/**
 * Turns a raw nodemailer/SMTP error into something a person can act on.
 * `stage` says which step failed: connect (reach the server), tls (secure the connection) or auth (sign in).
 */
export function explainSmtpError(e, cfg = {}) {
  const code = String(e?.code || '');
  const rc = Number(e?.responseCode || 0);
  const raw = String(e?.message || 'Unknown error');
  const host = cfg.host || 'the server';
  const port = cfg.port || '';
  const gmail = /gmail|googlemail/i.test(cfg.host || '');
  const microsoft = /office365|outlook|hotmail|live\.com/i.test(cfg.host || '');
  const out = (stage, message, hint) => ({ ok: false, stage, message, hint, code: code || undefined, detail: raw.slice(0, 300) });

  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(raw) || code === 'EDNS') return out('connect', `Server "${host}" was not found`, 'Check the SMTP host for typos (for example smtp.gmail.com) and that this computer is online.');
  if (/ECONNREFUSED/i.test(raw)) return out('connect', `${host}:${port} refused the connection`, 'The port is closed or wrong. Common ports: 587 (STARTTLS) and 465 (SSL). Also check that a firewall is not blocking it.');
  if (/wrong version number|ssl3_get_record|packet length too long|EPROTO/i.test(raw)) return out('tls', 'Port and security setting do not match', 'Use port 465 with "SSL/TLS" switched ON, or port 587 with it OFF (the server upgrades with STARTTLS).');
  if (/self[- ]signed|certificate|CERT_|altnames|ETLS/i.test(raw) || code === 'ETLS') return out('tls', 'The server\'s security certificate was rejected', 'The certificate is expired, self-signed or issued for a different host name. Use the exact host name your provider gives you.');
  if (code === 'EAUTH' || [530, 534, 535].includes(rc) || /Invalid login|authentication (failed|unsuccessful)|Username and Password not accepted|AUTH/i.test(raw)) {
    const hint = gmail
      ? 'Gmail needs an App Password, not your normal password: Google Account → Security → 2-Step Verification → App passwords.'
      : microsoft
        ? 'Check the password. Microsoft 365 may also have "Authenticated SMTP" turned off for this mailbox — your admin can enable it. With MFA, create an app password.'
        : 'Check the username (it is often the full email address) and the password. Some providers need an app-specific password or API key.';
    return out('auth', 'Sign-in was rejected', hint);
  }
  if (code === 'ETIMEDOUT' || code === 'ECONNTIMEOUT' || code === 'EGREETING' || /timeout|timed out/i.test(raw)) return out('connect', `No answer from ${host}${port ? `:${port}` : ''}`, 'The server did not reply in time. Your network or hosting provider may block this port — try 587 or 465, or another network.');
  if (code === 'ECONNECTION' || code === 'ESOCKET' || /ECONNRESET|socket/i.test(raw)) return out('connect', 'The connection was closed by the server', 'Check host, port and the SSL/TLS setting. Some providers only accept connections from allowed IP addresses.');
  return out('unknown', raw.split('\n')[0].slice(0, 200), 'Check the details and try again. If it keeps failing, the technical detail below helps your email provider diagnose it.');
}
