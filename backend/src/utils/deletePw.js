// The delete password: a separate password (set by an admin in Settings) that must accompany every permanent delete.
// With none set, deletes stay locked. It is stored hashed in cd_settings.
import bcrypt from 'bcryptjs';
const fails = new Map(); // userId -> { n, until }
export const deletePwIsSet = async pool => !!((await pool.query("SELECT value FROM cd_settings WHERE key='delete_pw_hash'")).rows[0] || {}).value;
export async function setDeletePw(pool, plain) {
  const h = await bcrypt.hash(plain, 10);
  await pool.query("INSERT INTO cd_settings (key,value) VALUES ('delete_pw_hash',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [h]);
}
// Returns { ok:true } or { ok:false, status, error }. Reads the X-Delete-Password header (or body.deletePassword).
export async function verifyDeletePassword(pool, req) {
  const uid = (req.user && req.user.userId) || req.ip, f = fails.get(uid);
  if (f && f.n >= 5 && f.until > Date.now()) return { ok: false, status: 429, error: 'Too many wrong delete passwords. Try again in 15 minutes.' };
  const row = (await pool.query("SELECT value FROM cd_settings WHERE key='delete_pw_hash'")).rows[0];
  if (!row || !row.value) return { ok: false, status: 403, error: 'Deleting is locked. An admin must first set a delete password in Settings.' };
  const given = String(req.headers['x-delete-password'] || (req.body && req.body.deletePassword) || '');
  if (!given || !(await bcrypt.compare(given, row.value))) {
    const n = (f && f.until > Date.now() ? f.n : 0) + 1; fails.set(uid, { n, until: Date.now() + 15 * 60e3 });
    return { ok: false, status: 403, error: 'Wrong delete password.' };
  }
  fails.delete(uid); return { ok: true };
}
// Express helper: respond and return false when the password is missing or wrong.
export async function needDeletePw(pool, req, res) {
  const r = await verifyDeletePassword(pool, req);
  if (!r.ok) res.status(r.status).json({ error: r.error });
  return r.ok;
}
