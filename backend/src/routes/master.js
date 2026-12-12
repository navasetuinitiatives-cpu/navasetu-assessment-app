// Counsellor home + master lead sheet + password-protected deletes.
// "Leads" live in four places (CRM individuals, Career Discovery students, school-programme students, Teacher Wellness schools);
// this router presents them as one sheet. It is a live view over those tables, so a status change made anywhere shows everywhere.
import express from 'express';
import bcrypt from 'bcryptjs';
import { requireAuth } from '../middleware/auth.js';
import { deletePwIsSet, setDeletePw, needDeletePw } from '../utils/deletePw.js';

export const STAGES = [['fresh_lead', 'New'], ['contacted', 'Contacted'], ['counselling_booked', 'Counselling booked'], ['counselled', 'Counselled'], ['plan_taken', 'Plan taken'], ['junked', 'Closed']];
export const STAGE_KEYS = STAGES.map(s => s[0]);
const LEGACY = { new: 'fresh_lead', submitted: 'fresh_lead', interested: 'contacted', converted: 'plan_taken', 'not-interested': 'junked' };
export const normStage = s => (STAGE_KEYS.includes(s) ? s : LEGACY[s] || 'fresh_lead');
export const CATEGORIES = [['individual', 'Individual clients'], ['career_discovery', 'Career Discovery students'], ['school_programme', 'School programme students'], ['teacher_wellness', 'Teacher Wellness B2B']];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const parseKey = k => { const m = /^([ucs]):(.+)$/.exec(String(k || '')); if (!m) return null; if (m[1] === 'c' && !/^\d+$/.test(m[2])) return null; if (m[1] !== 'c' && !UUID.test(m[2])) return null; return { t: m[1], id: m[2] }; };
const cut = (v, n) => String(v == null ? '' : v).slice(0, n);

export function createMasterRouter(pool) {
  const router = express.Router();
  const wrap = f => (req, res) => f(req, res).catch(e => { console.error('master:', e); res.status(500).json({ error: 'Something went wrong.' }); });
  const staff = (req, res, next) => (['platform_admin', 'counsellor'].includes(req.user.role) ? next() : res.status(403).json({ error: 'Staff access required.' }));
  const adminOnly = (req, res, next) => (req.user.role === 'platform_admin' ? next() : res.status(403).json({ error: 'Admin access required.' }));
  const isC = req => req.user.role === 'counsellor';
  router.use(requireAuth, staff);

  // Everyone a lead can be assigned to: active counsellors, plus admins (an admin can counsel too)
  const staffList = async () => (await pool.query("SELECT id, full_name, role, display_title, profile_photo FROM users WHERE role IN ('counsellor','platform_admin') AND COALESCE(status,'active')='active' ORDER BY role DESC, full_name")).rows;

  // All leads, normalised. A counsellor only ever gets their own.
  async function allLeads(req, f) {
    f = f || {};
    const mine = isC(req) ? req.user.userId : null, want = mine || (UUID.test(f.counsellor || '') ? f.counsellor : null), none = !mine && f.counsellor === 'none';
    const scope = a => (want ? ' AND ' + a + ' = $1' : none ? ' AND ' + a + ' IS NULL' : ''), args = want ? [want] : [];
    const out = [];
    const ind = await pool.query(`SELECT u.id, u.full_name, u.email, u.phone_number, u.lead_status, u.assigned_to, u.created_at, u.city, u.state FROM users u LEFT JOIN cd_leads c ON c.user_id = u.id WHERE u.role='individual' AND u.deleted_at IS NULL AND c.id IS NULL${scope('u.assigned_to')}`, args);
    for (const r of ind.rows) out.push({ key: 'u:' + r.id, category: 'individual', name: r.full_name || r.email, sub: [r.city, r.state].filter(Boolean).join(', '), contact: r.phone_number || '', email: r.email || '', stage: normStage(r.lead_status), assignedTo: r.assigned_to || null, createdAt: r.created_at });
    const cd = await pool.query(`SELECT l.id, l.source, l.student_name, l.contact_name, l.mobile, l.email, l.class_label, l.status, l.assigned_to, l.created_at, l.school_name, sc.name AS school_label FROM cd_leads l LEFT JOIN cd_schools sc ON sc.id = l.school_id WHERE 1=1${scope('l.assigned_to')}`, args);
    for (const r of cd.rows) {
      const school = r.school_label || r.school_name || '';
      out.push({ key: 'c:' + r.id, category: r.source === 'school' ? 'school_programme' : 'career_discovery', name: r.student_name || r.contact_name, sub: [r.class_label ? 'Class ' + r.class_label : '', school].filter(Boolean).join(' · '), school, classLabel: r.class_label || '', parent: r.contact_name || '', contact: r.mobile || '', email: r.email || '', stage: normStage(r.status), assignedTo: r.assigned_to || null, createdAt: r.created_at });
    }
    const sc = await pool.query(`SELECT id, name, district, state, contact_name, contact_phone, contact_email, lead_status, assigned_to, created_at FROM schools WHERE COALESCE(status,'active') <> 'archived'${scope('assigned_to')}`, args);
    for (const r of sc.rows) out.push({ key: 's:' + r.id, category: 'teacher_wellness', name: r.name, sub: [r.district, r.state].filter(Boolean).join(', '), parent: r.contact_name || '', contact: r.contact_phone || '', email: r.contact_email || '', stage: normStage(r.lead_status), assignedTo: r.assigned_to || null, createdAt: r.created_at });
    return out;
  }

  // Home: one card per counsellor with their pipeline. Admin sees everyone (plus unassigned); a counsellor sees only themselves.
  router.get('/summary', wrap(async (req, res) => {
    const leads = await allLeads(req), staffRows = await staffList(), by = new Map();
    const blank = () => ({ total: 0, stages: Object.fromEntries(STAGE_KEYS.map(k => [k, 0])), categories: Object.fromEntries(CATEGORIES.map(c => [c[0], 0])) });
    const bump = (o, l) => { o.total++; o.stages[l.stage]++; o.categories[l.category]++; };
    for (const l of leads) { const k = l.assignedTo || 'none'; if (!by.has(k)) by.set(k, blank()); bump(by.get(k), l); }
    const card = u => ({ id: u.id, name: u.full_name, title: u.display_title || '', photo: u.profile_photo || '', role: u.role, ...(by.get(u.id) || blank()) });
    let cards = staffRows.filter(u => u.role === 'counsellor' || u.profile_photo || by.has(u.id)).map(card);
    if (isC(req)) cards = cards.filter(c => c.id === req.user.userId);
    const un = isC(req) ? null : { id: 'none', name: 'Unassigned', title: 'Waiting for a counsellor', photo: '', role: '', ...(by.get('none') || blank()) };
    const all = blank(); leads.forEach(l => bump(all, l));
    res.json({ stages: STAGES.map(([key, label]) => ({ key, label })), categories: CATEGORIES.map(([key, label]) => ({ key, label })), counsellors: cards, unassigned: un, totals: all });
  }));

  router.get('/staff', wrap(async (req, res) => {
    if (isC(req)) return res.json({ staff: [] });
    res.json({ staff: (await staffList()).map(u => ({ id: u.id, name: u.full_name, role: u.role })) });
  }));

  router.get('/leads', wrap(async (req, res) => {
    const q = req.query || {};
    let rows = await allLeads(req, q);
    if (CATEGORIES.some(c => c[0] === q.category)) rows = rows.filter(r => r.category === q.category);
    if (STAGE_KEYS.includes(q.stage)) rows = rows.filter(r => r.stage === q.stage);
    const t = cut(q.q, 60).toLowerCase().trim();
    if (t) rows = rows.filter(r => [r.name, r.contact, r.email, r.parent, r.sub].some(x => String(x || '').toLowerCase().includes(t)));
    const names = new Map((await staffList()).map(u => [u.id, u.full_name]));
    rows.forEach(r => { r.assignedName = r.assignedTo ? names.get(r.assignedTo) || '' : ''; });
    rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({ total: rows.length, leads: rows.slice(0, 1000), canTransfer: !isC(req) });
  }));

  // Can this user touch this lead? Returns the row's assigned_to (null if unassigned) or undefined when it does not exist.
  const TBL = { u: ['users', 'id', 'lead_status', "AND role='individual'"], c: ['cd_leads', 'id', 'status', ''], s: ['schools', 'id', 'lead_status', ''] };
  const owner = async (k) => { const [t, id, , x] = TBL[k.t]; const r = (await pool.query(`SELECT assigned_to FROM ${t} WHERE ${id}=$1 ${x}`, [k.t === 'c' ? Number(k.id) : k.id])).rows[0]; return r ? r.assigned_to || null : undefined; };

  router.put('/leads/:key/status', wrap(async (req, res) => {
    const k = parseKey(req.params.key), stage = (req.body || {}).stage;
    if (!k) return res.status(400).json({ error: 'Bad lead.' });
    if (!STAGE_KEYS.includes(stage)) return res.status(400).json({ error: 'Unknown stage.' });
    const o = await owner(k);
    if (o === undefined || (isC(req) && o !== req.user.userId)) return res.status(404).json({ error: 'Lead not found.' });
    const [t, id, col, x] = TBL[k.t];
    await pool.query(`UPDATE ${t} SET ${col}=$1 WHERE ${id}=$2 ${x}`, [stage, k.t === 'c' ? Number(k.id) : k.id]);
    res.json({ ok: true, stage });
  }));

  // Only an admin can hand a lead to a different counsellor (or take it back to unassigned)
  router.put('/leads/:key/assign', adminOnly, wrap(async (req, res) => {
    const k = parseKey(req.params.key), to = (req.body || {}).counsellorId || null;
    if (!k) return res.status(400).json({ error: 'Bad lead.' });
    if (to && (!UUID.test(to) || !(await pool.query("SELECT id FROM users WHERE id=$1 AND role IN ('counsellor','platform_admin') AND COALESCE(status,'active')='active'", [to])).rows[0])) return res.status(400).json({ error: 'That counsellor is not available.' });
    if ((await owner(k)) === undefined) return res.status(404).json({ error: 'Lead not found.' });
    const [t, id, , x] = TBL[k.t];
    await pool.query(`UPDATE ${t} SET assigned_to=$1 WHERE ${id}=$2 ${x}`, [to, k.t === 'c' ? Number(k.id) : k.id]);
    res.json({ ok: true });
  }));

  /* ---------- delete password ---------- */
  router.get('/delete-password', adminOnly, wrap(async (req, res) => res.json({ set: await deletePwIsSet(pool) })));
  router.put('/delete-password', adminOnly, wrap(async (req, res) => {
    const b = req.body || {}, np = String(b.newPassword || '');
    if (np.length < 6) return res.status(400).json({ error: 'The delete password must be at least 6 characters.' });
    const me = (await pool.query('SELECT password_hash FROM users WHERE id=$1', [req.user.userId])).rows[0];
    if (!me || !(await bcrypt.compare(String(b.accountPassword || ''), me.password_hash || ''))) return res.status(403).json({ error: 'Your login password is not correct.' });
    await setDeletePw(pool, np); res.json({ ok: true });
  }));

  /* ---------- permanent deletes (admin + delete password) ---------- */
  const attempt = async q => { try { await pool.query(q[0], q[1]); } catch (e) { /* table or column may not exist on this install */ } };
  async function purgeUser(id) {
    for (const t of ['lead_activity', 'consultation_requests', 'consultants', 'orders', 'reports', 'assessments']) await attempt([`DELETE FROM ${t} WHERE user_id=$1`, [id]]);
    await attempt(['DELETE FROM cd_detailed WHERE user_id=$1', [id]]);
    await attempt(['UPDATE school_teachers SET user_id=NULL WHERE user_id=$1', [id]]);
    await attempt(['UPDATE audit_logs SET actor_user_id=NULL WHERE actor_user_id=$1', [id]]);
    await attempt(['DELETE FROM user_demographics WHERE user_id=$1', [id]]);
    await pool.query("DELETE FROM users WHERE id=$1 AND role IN ('individual','teacher')", [id]);
  }
  async function purgeCdLead(id) {
    const l = (await pool.query('SELECT user_id FROM cd_leads WHERE id=$1', [id])).rows[0];
    await attempt(['DELETE FROM cd_detailed WHERE lead_id=$1', [id]]);
    await attempt(['UPDATE cd_codes SET used_by_lead=NULL WHERE used_by_lead=$1', [id]]);
    await pool.query('DELETE FROM cd_leads WHERE id=$1', [id]);
    if (l && l.user_id) await purgeUser(l.user_id);
  }
  const gate = async (req, res) => needDeletePw(pool, req, res);

  router.delete('/leads/:key', adminOnly, wrap(async (req, res) => {
    const k = parseKey(req.params.key); if (!k) return res.status(400).json({ error: 'Bad lead.' });
    if (!(await gate(req, res))) return;
    if ((await owner(k)) === undefined) return res.status(404).json({ error: 'Lead not found.' });
    if (k.t === 'u') await purgeUser(k.id);
    else if (k.t === 'c') await purgeCdLead(Number(k.id));
    else await purgeTeacherSchool(k.id);
    res.json({ ok: true });
  }));

  async function purgeTeacherSchool(id) {
    await attempt(['DELETE FROM school_teachers WHERE school_id=$1', [id]]);
    await attempt(['DELETE FROM school_analytics WHERE school_id=$1', [id]]);
    await attempt(['UPDATE users SET school_id=NULL WHERE school_id=$1', [id]]);
    await pool.query('DELETE FROM schools WHERE id=$1', [id]);
  }
  router.delete('/teacher-schools/:id', adminOnly, wrap(async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Bad school.' });
    if (!(await gate(req, res))) return;
    await purgeTeacherSchool(req.params.id); res.json({ ok: true });
  }));
  // A teacher (a name on a school's roster)
  router.delete('/teachers/:schoolId/:teacherId', adminOnly, wrap(async (req, res) => {
    if (!UUID.test(req.params.schoolId) || !UUID.test(req.params.teacherId)) return res.status(400).json({ error: 'Bad teacher.' });
    if (!(await gate(req, res))) return;
    await pool.query('DELETE FROM school_teachers WHERE id=$1 AND school_id=$2', [req.params.teacherId, req.params.schoolId]); res.json({ ok: true });
  }));
  // A Career Discovery school; ?students=1 also removes the children who joined through its link
  router.delete('/career-schools/:id', adminOnly, wrap(async (req, res) => {
    const id = Number(req.params.id); if (!Number.isInteger(id)) return res.status(400).json({ error: 'Bad school.' });
    if (!(await gate(req, res))) return;
    if (req.query.students === '1') for (const r of (await pool.query('SELECT id FROM cd_leads WHERE school_id=$1', [id])).rows) await purgeCdLead(r.id);
    else await pool.query('UPDATE cd_leads SET school_id=NULL WHERE school_id=$1', [id]);
    await attempt(['DELETE FROM cd_submissions WHERE school_id=$1', [id]]);
    await attempt(['DELETE FROM cd_codes WHERE school_id=$1', [id]]);
    await pool.query('DELETE FROM cd_schools WHERE id=$1', [id]); res.json({ ok: true });
  }));
  router.delete('/codes/:id', adminOnly, wrap(async (req, res) => {
    if (!(await gate(req, res))) return;
    await pool.query('DELETE FROM cd_codes WHERE id=$1', [Number(req.params.id)]); res.json({ ok: true });
  }));
  // Teacher Wellness: set the stage / counsellor / contact notes of a school block are handled by the lead routes above.
  return router;
}
