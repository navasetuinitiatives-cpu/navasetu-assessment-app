// Sends an email from NavaSetu's own address, with optional attachments. Railway blocks SMTP, so both routes use HTTPS:
//  1) Gmail API with an OAuth refresh token (the way NS CRM sends)  - variables GMAIL_OAUTH_CLIENT_ID, GMAIL_OAUTH_CLIENT_SECRET, GMAIL_OAUTH_REFRESH_TOKEN (and optional GMAIL_SENDER)
//  2) Resend                                                         - variables RESEND_API_KEY and MAIL_FROM
// Gmail is used when it is set up; otherwise Resend.
// A refresh token can come from Railway (GMAIL_OAUTH_REFRESH_TOKEN) or from the 'Connect Gmail' button in Settings (kept in the database)
let storedRefresh = '';
export const setStoredRefresh = t => { storedRefresh = t || ''; };
const refreshTok = () => process.env.GMAIL_OAUTH_REFRESH_TOKEN || storedRefresh;
const gmailOn = () => !!(process.env.GMAIL_OAUTH_CLIENT_ID && process.env.GMAIL_OAUTH_CLIENT_SECRET && refreshTok());
const resendOn = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
export const mailConfigured = () => gmailOn() || resendOn();
export const mailRoute = () => (gmailOn() ? 'gmail' : resendOn() ? 'resend' : '');
export const MAX_ATTACH_BYTES = 18 * 1024 * 1024;
const SIG = '\n\n--\nNavaSetu Initiatives\nWhatsApp 8448835109 · Call 8556840001\nnavasetuinitiatives@gmail.com · www.navasetu.online';
const b64url = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hdr = s => (/^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + Buffer.from(s, 'utf8').toString('base64') + '?=');
const wrap76 = s => s.replace(/(.{76})/g, '$1\r\n');
const clean = s => String(s || '').replace(/[\r\n]+/g, ' ').trim();

// attachments: [{ filename, mime, base64 }]
export function buildMime({ from, to, cc, bcc, subject, text, replyTo, attachments }) {
  const bnd = 'ns_' + Math.random().toString(36).slice(2) + Date.now().toString(36), body = (text || '').replace(/\r?\n/g, '\r\n');
  const head = ['From: ' + clean(from), 'To: ' + clean(Array.isArray(to) ? to.join(', ') : to), ...(cc && cc.length ? ['Cc: ' + clean(cc.join(', '))] : []), ...(bcc && bcc.length ? ['Bcc: ' + clean(bcc.join(', '))] : []), 'Reply-To: ' + clean(replyTo || from), 'Subject: ' + hdr(clean(subject)), 'MIME-Version: 1.0'];
  const textPart = 'Content-Type: text/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n' + wrap76(Buffer.from(body, 'utf8').toString('base64'));
  if (!attachments || !attachments.length) return head.join('\r\n') + '\r\n' + textPart + '\r\n';
  const parts = [`--${bnd}\r\n${textPart}`];
  for (const a of attachments) {
    const fn = clean(a.filename).replace(/"/g, '');
    parts.push(`--${bnd}\r\nContent-Type: ${clean(a.mime) || 'application/octet-stream'}; name="${hdr(fn)}"\r\nContent-Disposition: attachment; filename="${hdr(fn)}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(a.base64)}`);
  }
  return head.join('\r\n') + `\r\nContent-Type: multipart/mixed; boundary="${bnd}"\r\n\r\n` + parts.join('\r\n') + `\r\n--${bnd}--\r\n`;
}

async function viaGmail({ to, cc, bcc, subject, text, replyTo, attachments, noSig }) {
  const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GMAIL_OAUTH_CLIENT_ID, client_secret: process.env.GMAIL_OAUTH_CLIENT_SECRET, refresh_token: refreshTok(), grant_type: 'refresh_token' }) });
  const tj = await tr.json().catch(() => ({}));
  if (!tr.ok || !tj.access_token) throw new Error('Gmail sign-in failed (' + (tj.error_description || tj.error || tr.status) + '). The Gmail connection may need to be set up again.');
  const from = process.env.GMAIL_SENDER || 'NavaSetu Initiatives <navasetuinitiatives@gmail.com>';
  const raw = b64url(buildMime({ from, to, cc, bcc, subject, text: text + (noSig ? '' : SIG), replyTo, attachments }));
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: 'Bearer ' + tj.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Gmail refused it: ' + ((j.error && j.error.message) || r.status));
  return j;
}
async function viaResend({ to, cc, bcc, subject, text, replyTo, attachments, noSig }) {
  const body = { from: process.env.MAIL_FROM, to: [].concat(to), ...(cc && cc.length ? { cc } : {}), ...(bcc && bcc.length ? { bcc } : {}), subject, text: text + (noSig ? '' : SIG), reply_to: replyTo || process.env.MAIL_REPLY_TO || 'navasetuinitiatives@gmail.com' };
  if (attachments && attachments.length) body.attachments = attachments.map(a => ({ filename: a.filename, content: a.base64 }));
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('The email service refused it: ' + (j.message || j.error || r.status));
  return j;
}
export async function sendLeadMail(msg) {
  if (!mailConfigured()) { const e = new Error('Email sending is not set up yet. Add the Gmail connection (GMAIL_OAUTH_CLIENT_ID, GMAIL_OAUTH_CLIENT_SECRET, GMAIL_OAUTH_REFRESH_TOKEN) or RESEND_API_KEY and MAIL_FROM to this service in Railway, the same values NS CRM uses.'); e.code = 'not_configured'; throw e; }
  return gmailOn() ? viaGmail(msg) : viaResend(msg);
}
