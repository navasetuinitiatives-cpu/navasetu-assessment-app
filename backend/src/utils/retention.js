// Data lifecycle: dormant archive (idle accounts), and the automatic clean-up of students whose dashboard has been on hold for 2 months.
import zlib from 'zlib';
import { planOf } from './plans.js';
import { accessState, ymd, addMonths } from './access.js';

export const DORMANT_DEFAULT_MONTHS = 60;
const setting = async (pool, k, d) => { const r = (await pool.query('SELECT value FROM cd_settings WHERE key=$1', [k])).rows[0]; return r && r.value ? r.value : d; };
export const dormantMonths = async pool => Math.max(1, Number(await setting(pool, 'dormant_months', DORMANT_DEFAULT_MONTHS)) || DORMANT_DEFAULT_MONTHS);

// Move the heavy answers and report of an idle student into the archive. Nothing is lost; it is restored the next time they log in or staff open them.
export async function archiveLead(pool, leadId) {
  const l = (await pool.query('SELECT id, answers FROM cd_leads WHERE id=$1', [leadId])).rows[0]; if (!l) return false;
  const d = (await pool.query('SELECT id, answers, result FROM cd_detailed WHERE lead_id=$1', [leadId])).rows[0];
  const payload = zlib.gzipSync(JSON.stringify({ leadAnswers: l.answers || null, answers: d ? d.answers : null, result: d ? d.result : null })).toString('base64');
  await pool.query('INSERT INTO cd_archive (lead_id,payload,archived_at) VALUES ($1,$2,CURRENT_TIMESTAMP) ON CONFLICT (lead_id) DO UPDATE SET payload=EXCLUDED.payload, archived_at=CURRENT_TIMESTAMP', [leadId, payload]);
  if (d) await pool.query("UPDATE cd_detailed SET answers='{}', result=NULL WHERE id=$1", [d.id]);
  await pool.query('UPDATE cd_leads SET answers=NULL, dormant_at=CURRENT_TIMESTAMP WHERE id=$1', [leadId]);
  return true;
}
export async function restoreLead(pool, leadId) {
  const a = (await pool.query('SELECT payload FROM cd_archive WHERE lead_id=$1', [leadId])).rows[0];
  if (a) {
    const p = JSON.parse(zlib.gunzipSync(Buffer.from(a.payload, 'base64')).toString());
    if (p.leadAnswers) await pool.query('UPDATE cd_leads SET answers=$2 WHERE id=$1', [leadId, JSON.stringify(p.leadAnswers)]);
    await pool.query('UPDATE cd_detailed SET answers=$2, result=$3 WHERE lead_id=$1', [leadId, JSON.stringify(p.answers || {}), p.result ? JSON.stringify(p.result) : null]);
    await pool.query('DELETE FROM cd_archive WHERE lead_id=$1', [leadId]);
  }
  await pool.query('UPDATE cd_leads SET dormant_at=NULL, last_active_at=CURRENT_TIMESTAMP WHERE id=$1', [leadId]);
}
// Called when a student opens their dashboard: remember the visit (at most twice a day) and wake a dormant account.
export async function touchLead(pool, lead) {
  if (lead.dormant_at) { await restoreLead(pool, lead.id); return true; }
  const last = lead.last_active_at ? new Date(lead.last_active_at).getTime() : 0;
  if (Date.now() - last > 12 * 3600e3) await pool.query('UPDATE cd_leads SET last_active_at=CURRENT_TIMESTAMP WHERE id=$1', [lead.id]);
  return false;
}

// Delete a student's answers, reports and login. The contact details (name, mobile, email, school, class, Student ID) and the payment records stay.
export async function purgeLead(pool, lead, why = 'retention') {
  await pool.query('DELETE FROM cd_detailed WHERE lead_id=$1', [lead.id]);
  await pool.query('DELETE FROM cd_archive WHERE lead_id=$1', [lead.id]);
  if (lead.user_id) {
    await pool.query('DELETE FROM cd_resource_seen WHERE user_id=$1', [lead.user_id]).catch(() => {});
    await pool.query('DELETE FROM cd_notif_state WHERE user_id=$1', [lead.user_id]).catch(() => {});
  }
  await pool.query("UPDATE cd_leads SET answers=NULL, top_areas='[]', stream=NULL, user_id=NULL, dormant_at=NULL, purged_at=CURRENT_TIMESTAMP WHERE id=$1", [lead.id]);
  if (lead.user_id) await pool.query("DELETE FROM users WHERE id=$1 AND role='individual'", [lead.user_id]).catch(() => {});
  await pool.query('INSERT INTO cd_purge_log (lead_id,student_code,kind) VALUES ($1,$2,$3)', [lead.id, lead.student_code || null, why]);
}

// One pass. dryRun only counts. Returns what was (or would be) done.
export async function runRetention(pool, { now = new Date(), dryRun = false, limit = 300 } = {}) {
  const out = { purged: [], archived: [], dryRun };
  const rows = (await pool.query('SELECT * FROM cd_leads WHERE user_id IS NOT NULL AND purged_at IS NULL AND retention_hold=false ORDER BY id LIMIT 20000')).rows;
  for (const l of rows) {
    if (out.purged.length >= limit) break;
    const d = (await pool.query('SELECT * FROM cd_detailed WHERE lead_id=$1', [l.id])).rows[0];
    const st = accessState({ lead: l, detailed: d, plan: d && planOf(d.plan_key), now });
    if (st.state === 'revoked' && st.revokeOn && st.lockedFrom) { out.purged.push({ id: String(l.id), code: l.student_code, revokeOn: st.revokeOn }); if (!dryRun) await purgeLead(pool, l); }
  }
  const dm = await dormantMonths(pool), cutoff = addMonths(new Date(now), -dm);
  const idle = (await pool.query('SELECT id, student_code, last_active_at, created_at FROM cd_leads WHERE user_id IS NOT NULL AND purged_at IS NULL AND dormant_at IS NULL AND answers IS NOT NULL ORDER BY id LIMIT 20000')).rows;
  for (const l of idle) {
    if (out.archived.length >= limit) break;
    const seen = new Date(l.last_active_at || l.created_at);
    if (seen < cutoff) { out.archived.push({ id: String(l.id), code: l.student_code, lastSeen: ymd(seen) }); if (!dryRun) await archiveLead(pool, l.id); }
  }
  return out;
}
