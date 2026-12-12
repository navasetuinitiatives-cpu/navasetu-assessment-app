// Sends an email from NavaSetu's own address through Resend's HTTP API (Railway blocks SMTP, which is why NS CRM does the same).
// Needs two Railway variables on this service: RESEND_API_KEY and MAIL_FROM (e.g. "NavaSetu <hello@navasetu.online>", on a domain verified in Resend).
export const mailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
export async function sendLeadMail({ to, subject, text, replyTo }) {
  if (!mailConfigured()) { const e = new Error('Email sending is not set up yet. Add RESEND_API_KEY and MAIL_FROM to this service in Railway (the same values NS CRM uses).'); e.code = 'not_configured'; throw e; }
  const sig = '\n\n--\nNavaSetu Initiatives\nWhatsApp 8448835109 · Call 8556840001\nnavasetuinitiatives@gmail.com · www.navasetu.online';
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text: text + sig, reply_to: replyTo || process.env.MAIL_REPLY_TO || 'navasetuinitiatives@gmail.com' }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('The email service refused it: ' + (j.message || j.error || r.status));
  return j;
}
