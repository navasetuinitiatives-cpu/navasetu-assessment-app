// Counsellor home + master lead sheet + password-protected deletes.
// "Leads" live in four places (CRM individuals, Learning Curve students, school-programme students, Teacher Wellness schools);
// this router presents them as one sheet. It is a live view over those tables, so a status change made anywhere shows everywhere.
import express from 'express';
import { properName } from '../utils/name.js';
import bcrypt from 'bcryptjs';
import { requireAuth } from '../middleware/auth.js';
import { deletePwIsSet, setDeletePw, needDeletePw } from '../utils/deletePw.js';
import jwt from 'jsonwebtoken';
import { sendLeadMail, mailConfigured, mailRoute, setStoredRefresh, MAX_ATTACH_BYTES } from '../utils/leadMail.js';
import crypto from 'crypto';
import { PLANS, planOf, journey, deliverables, SESSION_SLOTS } from '../utils/plans.js';
import { accessState } from '../utils/access.js';
import { upgradeQuote } from './careerAccounts.js';

export const STAGES = [['fresh_lead', 'New'], ['free_assmt_filled', 'Free Assmt Filled'], ['free_consult_booked', 'Free Consult Booked'], ['free_consult_done', 'Free Consult Completed'], ['plans_shared', 'Plans Shared'], ['plan_taken', 'Plan Taken'], ['counselling_booked', 'Counselling 1 Booked'], ['counselled', 'Counselling 1 Completed'], ['c2_booked', 'Counselling 2 Booked'], ['counselling_2', 'Counselling 2 Completed'], ['c3_booked', 'Counselling 3 Booked'], ['counselling_3', 'Counselling 3 Completed'], ['follow_up_pending', 'Follow Up Pending'], ['junked', 'Junked'], ['identified', 'Identified'], ['outreach_sent', 'Outreach Sent'], ['proposal_sent', 'Proposal Sent'], ['interaction_sch', 'Interaction Sch'], ['completed', 'Completed'], ['contacted', 'Contacted'], ['assessment_filled', 'Detailed assessment filled']];
// Stage lists shown in the drop-down, by category: LC (career counselling) and the school categories get their own; every other category keeps the full list
const LC_STAGES = ['fresh_lead', 'free_assmt_filled', 'free_consult_booked', 'free_consult_done', 'plans_shared', 'plan_taken', 'counselling_booked', 'counselled', 'c2_booked', 'counselling_2', 'c3_booked', 'counselling_3', 'follow_up_pending', 'junked'];
const SCH_STAGES = ['identified', 'outreach_sent', 'proposal_sent', 'follow_up_pending', 'interaction_sch', 'completed', 'junked'];
const SCH_CATS = ['Def Sch', 'Pub Sch', 'Pvt Sch', 'SPS'];
const STAGES_FOR = { LC: LC_STAGES, ...Object.fromEntries(SCH_CATS.map(c => [c, SCH_STAGES])) };
// A free-assessment lead (answers on file) that nobody has moved yet reads "Free Assmt Filled"; a lead added by hand stays "New"
const hasAns = a => !!a && !['{}', '[]', 'null'].includes(JSON.stringify(a));
const freeStage = (st, filled) => (st === 'fresh_lead' && filled ? 'free_assmt_filled' : st);
export const STAGE_KEYS = STAGES.map(s => s[0]);
const LEGACY = { new: 'fresh_lead', submitted: 'fresh_lead', interested: 'contacted', converted: 'plan_taken', 'not-interested': 'junked' };
export const normStage = s => (STAGE_KEYS.includes(s) ? s : LEGACY[s] || 'fresh_lead');
export const CATEGORIES = [['individual', 'Individual clients'], ['career_discovery', 'Learning Curve students'], ['school_programme', 'School programme students'], ['teacher_wellness', 'Teacher Wellness B2B'], ['crm_institution', 'Schools and institutions'], ['crm_individual', 'Admissions and counselling clients'], ['crm_professional', 'Working professionals']];
// Lead types and sub-categories brought over from NS CRM
export const CRM_TYPES = { Institution: 'crm_institution', Individual: 'crm_individual', 'Working Professionals': 'crm_professional' };
// One list: the category of a lead is also its type. Short names as used by the team.
export const CATS = ['A&C - School', 'A&C - UG', 'A&C - PG', 'Online - UG', 'Online - PG', 'WX', 'LC', 'TW', 'Def Sch', 'Pub Sch', 'Pvt Sch', 'SPS'];
// Older NS CRM wording, shown under the nearest new category (stored values are left as they are)
const OLDCAT = { 'Defence Schools': 'Def Sch', 'Private Schools': 'Pvt Sch', 'Government Schools': 'Pub Sch', 'Career Counselling - School': 'A&C - School', 'Foreign UG': 'A&C - UG', 'Online - UG': 'Online - UG', 'Online - PG': 'Online - PG', 'Online MBA/ Ex-MBAs': 'WX' };
const catKind = c => (['Def Sch', 'Pub Sch', 'Pvt Sch'].includes(c) ? 'Institution' : c === 'WX' ? 'Working Professionals' : 'Individual');
export const CRM_SUBCATS = ['Defence Schools', 'Private Schools', 'Government Schools', 'Career Counselling - School', 'Foreign UG', 'Online - UG', 'Online - PG', 'Online MBA/ Ex-MBAs', 'Career Counselling - Professional', 'Transition Support'];
const ASSESS_STAGES = [['25', 'Class II–V'], ['67', 'Class VI–VII'], ['810', 'Class VIII–X'], ['12PCM', 'Class XI–XII Science with Maths'], ['12PCB', 'Class XI–XII Science with Biology'], ['12C', 'Class XI–XII Commerce with Maths'], ['12CNM', 'Class XI–XII Commerce without Maths'], ['12ARTS', 'Class XI–XII Humanities'], ['UG', 'College student'], ['WP', 'Working professional']];
export const ASSESS_STATUS = ['ID issued', 'Assessment in progress', 'Assessment completed', 'Closed'];
export const CRM_PRIORITY = ['Urgent', 'High', 'Medium', 'Low'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const parseKey = k => { const m = /^([ucsm]):(.+)$/.exec(String(k || '')); if (!m) return null; if ((m[1] === 'c' || m[1] === 'm') && !/^\d+$/.test(m[2])) return null; if (m[1] !== 'c' && m[1] !== 'm' && !UUID.test(m[2])) return null; return { t: m[1], id: m[2] }; };
const cut = (v, n) => String(v == null ? '' : v).slice(0, n);

export function createMasterRouter(pool) {
  const router = express.Router();
  const wrap = f => (req, res) => f(req, res).catch(e => { console.error('master:', e); res.status(500).json({ error: 'Something went wrong.' }); });
  const stageName = k => (STAGES.find(s => s[0] === k) || [0, k || '—'])[1];
  const staff = (req, res, next) => (['platform_admin', 'counsellor'].includes(req.user.role) ? next() : res.status(403).json({ error: 'Staff access required.' }));
  const adminOnly = (req, res, next) => (req.user.role === 'platform_admin' ? next() : res.status(403).json({ error: 'Admin access required.' }));
  const isC = req => req.user.role === 'counsellor';
  // ---- Gmail connection ('Connect Gmail' button in Settings). The refresh token is kept in the database. ----
  const redirectUri = req => `${req.protocol}://${req.get('host')}/api/master/mail/google/callback`;
  let mailReady = false;
  const mailEnsure = async () => { if (mailReady) return; await pool.query('CREATE TABLE IF NOT EXISTS mail_conn (id INT PRIMARY KEY, refresh_token TEXT NOT NULL, email TEXT, connected_by UUID, connected_at TIMESTAMPTZ DEFAULT NOW())'); mailReady = true; };
  const mailLoad = async () => { try { await mailEnsure(); const r = (await pool.query('SELECT refresh_token FROM mail_conn WHERE id=1')).rows[0]; setStoredRefresh(r ? r.refresh_token : ''); } catch (e) { console.error('mail load:', e.message); } };
  mailLoad();
  const donePage = (ok, msg) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;background:#FBF7EC;color:#1F2F5C;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0"><div style="max-width:420px;padding:28px;background:#fff;border-radius:14px;border:1px solid #e6dfc9;text-align:center"><h2 style="margin-top:0">${ok ? 'Gmail connected' : 'Could not connect Gmail'}</h2><p>${msg}</p><p><a href="/admin.html" style="color:#C8952A;font-weight:700">Back to the admin panel</a></p></div>`;
  router.get('/mail/google/callback', async (req, res) => {
    try {
      let st; try { st = jwt.verify(String(req.query.state || ''), process.env.JWT_SECRET); } catch (e) { return res.status(400).send(donePage(false, 'This link expired. Start again from Settings.')); }
      if (st.purpose !== 'mailconn') return res.status(400).send(donePage(false, 'Invalid request.'));
      if (req.query.error || !req.query.code) return res.status(400).send(donePage(false, 'Google did not give permission. Start again from Settings and allow sending email.'));
      const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: String(req.query.code), client_id: process.env.GMAIL_OAUTH_CLIENT_ID, client_secret: process.env.GMAIL_OAUTH_CLIENT_SECRET, redirect_uri: redirectUri(req), grant_type: 'authorization_code' }) });
      const tj = await tr.json().catch(() => ({}));
      if (!tr.ok || !tj.refresh_token) return res.status(400).send(donePage(false, 'Google did not return a long-lived permission (' + ((tj.error_description || tj.error || tr.status) + '').replace(/[<>]/g, '') + '). Start again and allow all.'));
      let email = ''; try { email = JSON.parse(Buffer.from(String(tj.id_token).split('.')[1], 'base64').toString()).email || ''; } catch (e) { /* optional */ }
      await mailEnsure();
      await pool.query('INSERT INTO mail_conn (id, refresh_token, email, connected_by) VALUES (1,$1,$2,$3) ON CONFLICT (id) DO UPDATE SET refresh_token=$1, email=$2, connected_by=$3, connected_at=NOW()', [tj.refresh_token, email, st.userId]);
      setStoredRefresh(tj.refresh_token);
      res.send(donePage(true, 'Emails from the app will now go out from ' + (email ? email.replace(/[<>&]/g, '') : 'your Gmail') + '.'));
    } catch (e) { console.error('mail callback:', e); res.status(500).send(donePage(false, 'Something went wrong. Try again.')); }
  });

  router.use(requireAuth, staff);

  // Everyone a lead can be assigned to: active counsellors, plus admins (an admin can counsel too)
  // Fixed order everywhere: Vibhuti, Sahil, Poonam, Suvidha, Pratyusha. Anyone added later follows, oldest first.
  const STAFF_ORDER = ['vibhuti', 'sahil', 'poonam', 'suvidha', 'pratyusha'];
  const staffRank = n => { const i = STAFF_ORDER.indexOf(String(n || '').trim().split(/\s+/)[0].toLowerCase()); return i < 0 ? 99 : i; };
  const staffList = async () => (await pool.query("SELECT id, full_name, role, display_title, profile_photo FROM users WHERE role IN ('counsellor','platform_admin') AND COALESCE(status,'active')='active' ORDER BY created_at, full_name")).rows.map((u, i) => ({ u, i })).sort((x, y) => staffRank(x.u.full_name) - staffRank(y.u.full_name) || x.i - y.i).map(x => x.u);

  // All leads, normalised. A counsellor only ever gets their own.
  async function allLeads(req, f) {
    f = f || {};
    const mine = isC(req) ? req.user.userId : null, want = mine || (UUID.test(f.counsellor || '') ? f.counsellor : null), none = !mine && f.counsellor === 'none';
    const scope = a => (want ? ' AND ' + a + ' = $1' : none ? ' AND ' + a + ' IS NULL' : ''), args = want ? [want] : [];
    const out = [];
    const ind = await pool.query(`SELECT u.id, u.full_name, u.email, u.phone_number, u.lead_status, u.assigned_to, u.created_at, u.city, u.state FROM users u LEFT JOIN cd_leads c ON c.user_id = u.id WHERE u.role='individual' AND u.deleted_at IS NULL AND c.id IS NULL${scope('u.assigned_to')}`, args);
    for (const r of ind.rows) out.push({ key: 'u:' + r.id, category: 'individual', name: r.full_name || r.email, sub: [r.city, r.state].filter(Boolean).join(', '), contact: r.phone_number || '', email: r.email || '', stage: normStage(r.lead_status), assignedTo: r.assigned_to || null, createdAt: r.created_at });
    const cd = await pool.query(`SELECT l.id, l.source, l.student_name, l.contact_name, l.mobile, l.email, l.class_label, l.status, l.assigned_to, l.created_at, l.school_name, l.student_code, l.school_id, (l.answers IS NOT NULL AND l.answers::text NOT IN ('null','{}','[]')) AS filled, sc.name AS school_label FROM cd_leads l LEFT JOIN cd_schools sc ON sc.id = l.school_id WHERE 1=1${scope('l.assigned_to')}`, args);
    for (const r of cd.rows) {
      const school = r.school_label || r.school_name || '';
      out.push({ key: 'c:' + r.id, category: r.source === 'school' ? 'school_programme' : 'career_discovery', name: r.student_name || r.contact_name, sub: [r.class_label ? 'Class ' + r.class_label : '', school].filter(Boolean).join(' · '), school, classLabel: r.class_label || '', parent: r.contact_name || '', contact: r.mobile || '', email: r.email || '', stage: freeStage(normStage(r.status), r.filled), assignedTo: r.assigned_to || null, createdAt: r.created_at, code: r.student_code || '' });
    }
    const sc = await pool.query(`SELECT id, name, district, state, contact_name, contact_phone, contact_email, lead_status, assigned_to, created_at FROM schools WHERE COALESCE(status,'active') <> 'archived'${scope('assigned_to')}`, args);
    for (const r of sc.rows) out.push({ key: 's:' + r.id, category: 'teacher_wellness', name: r.name, sub: [r.district, r.state].filter(Boolean).join(', '), parent: r.contact_name || '', contact: r.contact_phone || '', email: r.contact_email || '', stage: normStage(r.lead_status), assignedTo: r.assigned_to || null, createdAt: r.created_at });
    // Leads brought over from NS CRM (and any added since). The lead's own status is one of the stage keys.
    const cr = await pool.query(`SELECT c.*, COALESCE(m.priority, c.priority) AS pr FROM crm_leads c LEFT JOIN lead_meta m ON m.lead_key = 'm:' || c.id::text WHERE 1=1 ${scope('c.assigned_to')}`, args);
    for (const r of cr.rows) out.push({ key: 'm:' + r.id, category: CRM_TYPES[r.lead_type] || 'crm_individual', cat: CATS.includes(r.lead_category) ? r.lead_category : OLDCAT[r.lead_category] || '', priority: r.pr || '', updatedOwn: r.updated_at, name: r.name, sub: r.location || '', parent: r.contact_person || '', contact: r.mobile || '', email: r.email || '', stage: normStage(r.status), assignedTo: r.assigned_to || null, selfAssigned: !!(r.created_by && r.created_by === r.assigned_to), createdAt: r.created_at, legacyOwner: r.legacy_owner || '' });
    // Free (registered, no plan yet) or Paid (a plan was activated with an access code); school-link students come under their school programme
    const paid = new Set((await pool.query("SELECT lead_id FROM cd_detailed WHERE (plan_key IS NOT NULL AND plan_key NOT IN ('FB-SCHOOL','CC-SCHOOL')) OR code_id IS NOT NULL")).rows.map(r => String(r.lead_id)));
    const waiting = new Set((await pool.query("SELECT DISTINCT lead_id FROM cd_detailed WHERE status='submitted'")).rows.map(r => String(r.lead_id)));
    for (const l of out) l.review = l.key.startsWith('c:') && waiting.has(l.key.slice(2));
    for (const l of out) l.client = l.key.startsWith('c:') ? (l.category === 'school_programme' ? 'school' : paid.has(l.key.slice(2)) ? 'paid' : 'free') : l.key.startsWith('u:') ? 'free' : '';
    // a sub-category set by hand on leads that do not have one of their own (students, schools, individuals)
    const subs = new Map((await pool.query("SELECT lead_key, subcategory FROM lead_meta WHERE subcategory IS NOT NULL AND subcategory<>''")).rows.map(r => [r.lead_key, r.subcategory]));
    for (const l of out) {
      if (l.key.startsWith('m:')) continue;
      const v = subs.get(l.key);   // a hand-set category counts only if it is one of the new ones
      l.cat = CATS.includes(v) ? v : l.key.startsWith('s:') ? 'TW' : l.category === 'school_programme' ? 'SPS' : 'LC';
    }
    // when the lead was last touched: its own record, a stage change, a note or a logged communication
    const last = new Map();
    for (const t of ['lead_timeline', 'lead_comms']) for (const r of (await pool.query(`SELECT lead_key, MAX(created_at) AS at FROM ${t} GROUP BY lead_key`)).rows) { const v = new Date(r.at).getTime(); if (!last.has(r.lead_key) || v > last.get(r.lead_key)) last.set(r.lead_key, v); }
    for (const l of out) l.updatedAt = new Date(Math.max(new Date(l.createdAt || 0).getTime() || 0, l.updatedOwn ? new Date(l.updatedOwn).getTime() : 0, last.get(l.key) || 0) || 0).toISOString();
    // Admins only: which leads have a newer update (by anyone else) than the admin has looked at. Blue dot until the lead is opened.
    if (!isC(req)) {
      try {
        await seenEnsure();
        const uid = req.user.userId, me = await myName(req);
        let base = (await pool.query("SELECT seen_at FROM lead_seen WHERE user_id=$1 AND lead_key='*'", [uid])).rows[0];
        if (!base) { await pool.query("INSERT INTO lead_seen (user_id, lead_key, seen_at) VALUES ($1,'*',now()) ON CONFLICT DO NOTHING", [uid]); base = (await pool.query("SELECT seen_at FROM lead_seen WHERE user_id=$1 AND lead_key='*'", [uid])).rows[0]; }
        const seen = new Map((await pool.query('SELECT lead_key, seen_at FROM lead_seen WHERE user_id=$1', [uid])).rows.map(r => [r.lead_key, new Date(r.seen_at).getTime()]));
        const lastRows = (await pool.query(`SELECT DISTINCT ON (lead_key) lead_key, at, label, actor FROM (
          SELECT lead_key, created_at AS at, CASE kind WHEN 'status' THEN 'Stage changed' WHEN 'category' THEN 'Category changed' WHEN 'transfer' THEN 'Handed over' WHEN 'assign' THEN 'Assigned' ELSE COALESCE(NULLIF(text,''), kind) END AS label, by_name AS actor FROM lead_timeline
          UNION ALL SELECT lead_key, created_at, CASE type WHEN 'note' THEN 'Note added' WHEN 'call' THEN 'Call logged' WHEN 'whatsapp' THEN 'WhatsApp logged' WHEN 'email' THEN 'Email' WHEN 'meeting' THEN 'Meeting logged' ELSE 'Update' END, created_by_name FROM lead_comms) x
          ORDER BY lead_key, at DESC`)).rows;
        const lastBy = new Map(lastRows.map(r => [r.lead_key, r])), floor = new Date(base.seen_at).getTime();
        for (const l of out) {
          const r = lastBy.get(l.key); if (!r) continue;
          const at = new Date(r.at).getTime();
          if (at > Math.max(floor, seen.get(l.key) || 0) && (r.actor || '') !== me) l.unseen = { label: r.label || 'Update', by: r.actor || '', at: new Date(r.at).toISOString() };
        }
      } catch (e) { console.error('unseen:', e.message); }
    }
    return out;
  }

  let seenReady = false;
  const seenEnsure = async () => { if (seenReady) return; await pool.query('CREATE TABLE IF NOT EXISTS lead_seen (user_id UUID NOT NULL, lead_key TEXT NOT NULL, seen_at TIMESTAMP DEFAULT now(), PRIMARY KEY (user_id, lead_key))'); seenReady = true; };
  router.post('/leads/:key/seen', adminOnly, wrap(async (req, res) => { await seenEnsure(); await pool.query('INSERT INTO lead_seen (user_id, lead_key, seen_at) VALUES ($1,$2,now()) ON CONFLICT (user_id, lead_key) DO UPDATE SET seen_at=now()', [req.user.userId, req.params.key]); res.json({ ok: true }); }));
  router.post('/seen-all', adminOnly, wrap(async (req, res) => { await seenEnsure(); await pool.query("INSERT INTO lead_seen (user_id, lead_key, seen_at) VALUES ($1,'*',now()) ON CONFLICT (user_id, lead_key) DO UPDATE SET seen_at=now()", [req.user.userId]); await pool.query("DELETE FROM lead_seen WHERE user_id=$1 AND lead_key<>'*'", [req.user.userId]); res.json({ ok: true }); }));

  // Home: one card per counsellor with their pipeline. Admin sees everyone (plus unassigned); a counsellor sees only themselves.
  router.get('/summary', wrap(async (req, res) => {
    const leads = await allLeads(req), staffRows = await staffList(), by = new Map();
    const blank = () => ({ total: 0, stages: Object.fromEntries(STAGE_KEYS.map(k => [k, 0])), categories: Object.fromEntries(CATS.map(c => [c, 0])) });
    const bump = (o, l) => { o.total++; o.stages[l.stage]++; if (l.cat) o.categories[l.cat]++; };
    for (const l of leads) { const k = l.assignedTo || 'none'; if (!by.has(k)) by.set(k, blank()); bump(by.get(k), l); }
    const card = u => ({ id: u.id, name: u.full_name, title: u.display_title || '', photo: u.profile_photo || '', role: u.role, ...(by.get(u.id) || blank()) });
    let cards = staffRows.filter(u => u.role === 'counsellor' || u.profile_photo || by.has(u.id)).map(card);
    if (isC(req)) cards = cards.filter(c => c.id === req.user.userId);
    const un = isC(req) ? null : { id: 'none', name: 'Unassigned', title: 'Waiting for a counsellor', photo: '', role: '', ...(by.get('none') || blank()) };
    const all = blank(); leads.forEach(l => bump(all, l));
    const nmap = new Map(staffRows.map(u => [u.id, u.full_name]));
    const recent = leads.slice().sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 6).map(l => ({ key: l.key, name: l.name, cat: l.cat || '', stage: l.stage, updatedAt: l.updatedAt }));
    res.json({ stages: STAGES.map(([key, label]) => ({ key, label })), stagesFor: STAGES_FOR, categories: CATS.map(c => ({ key: c, label: c })), counsellors: cards, unassigned: un, totals: all, recent });
  }));

  router.get('/staff', wrap(async (req, res) => {
    if (isC(req)) return res.json({ staff: [] });
    res.json({ staff: (await staffList()).map(u => ({ id: u.id, name: u.full_name, role: u.role })) });
  }));

  router.get('/leads', wrap(async (req, res) => {
    const q = req.query || {};
    let rows = await allLeads(req, q);
    if (CATS.includes(q.category)) rows = rows.filter(r => r.cat === q.category);
    if (STAGE_KEYS.includes(q.stage)) rows = rows.filter(r => r.stage === q.stage);
    if (['free', 'paid', 'school'].includes(q.client)) rows = rows.filter(r => r.client === q.client);
    const t = cut(q.q, 60).toLowerCase().trim();
    if (t) rows = rows.filter(r => [r.name, r.contact, r.email, r.parent, r.sub, r.code].some(x => String(x || '').toLowerCase().includes(t)));
    const names = new Map((await staffList()).map(u => [u.id, u.full_name]));
    rows.forEach(r => { r.assignedName = r.assignedTo ? names.get(r.assignedTo) || '' : ''; });
    rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({ total: rows.length, leads: rows.slice(0, 1000), canTransfer: !isC(req) });
  }));

  // Can this user touch this lead? Returns the row's assigned_to (null if unassigned) or undefined when it does not exist.
  const TBL = { u: ['users', 'id', 'lead_status', "AND role='individual'"], c: ['cd_leads', 'id', 'status', ''], s: ['schools', 'id', 'lead_status', ''], m: ['crm_leads', 'id', 'status', ''] };
  const owner = async (k) => { const [t, id, , x] = TBL[k.t]; const r = (await pool.query(`SELECT assigned_to FROM ${t} WHERE ${id}=$1 ${x}`, [(k.t === 'c' || k.t === 'm') ? Number(k.id) : k.id])).rows[0]; return r ? r.assigned_to || null : undefined; };

  router.put('/leads/:key/status', wrap(async (req, res) => {
    const k = parseKey(req.params.key), stage = (req.body || {}).stage;
    if (!k) return res.status(400).json({ error: 'Bad lead.' });
    if (!STAGE_KEYS.includes(stage)) return res.status(400).json({ error: 'Unknown stage.' });
    const o = await owner(k);
    if (o === undefined || (isC(req) && o !== req.user.userId)) return res.status(404).json({ error: 'Lead not found.' });
    const [t, id, col, x] = TBL[k.t];
    const was = await pool.query(`SELECT ${col} AS s FROM ${t} WHERE ${id}=$1 ${x}`, [(k.t === 'c' || k.t === 'm') ? Number(k.id) : k.id]);
    await pool.query(`UPDATE ${t} SET ${col}=$1 WHERE ${id}=$2 ${x}`, [stage, (k.t === 'c' || k.t === 'm') ? Number(k.id) : k.id]);
    await logAct(req.params.key, 'status', normStage((was.rows[0] || {}).s), stage, '', await myName(req));
    res.json({ ok: true, stage });
  }));

  // Only an admin can hand a lead to a different counsellor (or take it back to unassigned)
  router.put('/leads/:key/assign', adminOnly, wrap(async (req, res) => {
    const k = parseKey(req.params.key), to = (req.body || {}).counsellorId || null;
    if (!k) return res.status(400).json({ error: 'Bad lead.' });
    if (to && (!UUID.test(to) || !(await pool.query("SELECT id FROM users WHERE id=$1 AND role IN ('counsellor','platform_admin') AND COALESCE(status,'active')='active'", [to])).rows[0])) return res.status(400).json({ error: 'That counsellor is not available.' });
    if ((await owner(k)) === undefined) return res.status(404).json({ error: 'Lead not found.' });
    const [t, id, , x] = TBL[k.t];
    const prev = await owner(k);
    await pool.query(`UPDATE ${t} SET assigned_to=$1 WHERE ${id}=$2 ${x}`, [to, (k.t === 'c' || k.t === 'm') ? Number(k.id) : k.id]);
    const nm = async id2 => (id2 ? ((await pool.query('SELECT full_name FROM users WHERE id=$1', [id2])).rows[0] || {}).full_name || '' : 'Unassigned');
    await logAct(req.params.key, 'transfer', await nm(prev), await nm(to), '', await myName(req));
    res.json({ ok: true });
  }));

  /* ---------- the lead page: details, reports, communication log, email, events, plan ---------- */
  const wall = d => { if (!(d instanceof Date)) return String(d || ''); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':00'; };
  const EMAILRE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/, COMM_TYPES = ['call', 'whatsapp', 'email', 'sms', 'meeting', 'note'];
  const myName = async req => ((await pool.query('SELECT full_name FROM users WHERE id=$1', [req.user.userId])).rows[0] || {}).full_name || '';
  const logAct = (key, kind, from, to, text, by) => pool.query('INSERT INTO lead_timeline (lead_key,kind,from_value,to_value,text,by_name) VALUES ($1,$2,$3,$4,$5,$6)', [key, kind, from || null, to || null, text || null, by || null]).catch(() => {});
  // Loads the lead and refuses (404) when a counsellor asks for someone else's lead
  async function guard(req, res) {
    const k = parseKey(req.params.key); if (!k) { res.status(400).json({ error: 'Bad lead.' }); return null; }
    const o = await owner(k);
    if (o === undefined || (isC(req) && o !== req.user.userId)) { res.status(404).json({ error: 'Lead not found.' }); return null; }
    return k;
  }
  // A one-time code the student types on the login page to choose a new password (valid 3 days)
  const issueReset = async (req, res, uid, leadKey, leadId) => {
    const u = uid && (await pool.query("SELECT id, full_name FROM users WHERE id=$1 AND role='individual'", [uid])).rows[0];
    let lead = null, name = u ? (u.full_name || '') : '';
    if (!u) { // no login exists yet: the code will create one when the student uses it (matched by the mobile number on the lead)
      lead = leadId ? (await pool.query('SELECT id, student_name, mobile, email FROM cd_leads WHERE id=$1', [Number(leadId)])).rows[0] : null;
      const m = lead && String(lead.mobile || '').replace(/\D/g, '').slice(-10);
      if (!lead || !/^[6-9]\d{9}$/.test(m || '')) return res.status(400).json({ error: 'This student has no login yet and the lead has no valid 10-digit mobile number. Add the mobile number first, or ask the student to register on the student page.' });
      name = properName(lead.student_name || '');
    }
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let raw = ''; for (const b of crypto.randomBytes(8)) raw += A[b % A.length];
    const code = raw.slice(0, 4) + '-' + raw.slice(4);
    if (u) await pool.query("UPDATE password_resets SET used_at=CURRENT_TIMESTAMP WHERE user_id=$1 AND used_at IS NULL", [u.id]);
    else await pool.query("UPDATE password_resets SET used_at=CURRENT_TIMESTAMP WHERE lead_id=$1 AND used_at IS NULL", [lead.id]);
    await pool.query("INSERT INTO password_resets (user_id, lead_id, code_hash, created_by, expires_at) VALUES ($1,$2,$3,$4,CURRENT_TIMESTAMP + interval '3 days')", [u ? u.id : null, u ? null : lead.id, crypto.createHash('sha256').update(raw).digest('hex'), req.user.userId]);
    if (leadKey) await pool.query("INSERT INTO lead_comms (lead_key,type,direction,summary,body,created_by,created_by_name) VALUES ($1,'note','out',$2,$3,$4,$5)", [leadKey, u ? 'Password reset code issued' : 'Login set-up code issued', (u ? 'A one-time reset code was generated for the student.' : 'The student has no login yet; a one-time code was generated that creates it.') + ' It is valid for 3 days.', req.user.userId, await myName(req)]);
    res.json({ ok: true, code, validDays: 3, name, newLogin: !u, mobile: u ? '' : String(lead.mobile).replace(/\D/g, '').slice(-10) });
  };
  router.post('/leads/:key/reset-code', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    let uid = null;
    if (k.t === 'u') uid = k.id; else if (k.t === 'c') uid = ((await pool.query('SELECT user_id FROM cd_leads WHERE id=$1', [Number(k.id)])).rows[0] || {}).user_id;
    else return res.status(400).json({ error: 'Teacher Wellness schools have no student login.' });
    await issueReset(req, res, uid, req.params.key, k.t === 'c' ? k.id : null);
  }));
  // Find a student account by name, mobile, email or school roll login, then issue a reset code (counsellors: their own students only)
  router.get('/students', wrap(async (req, res) => {
    const q = cut(req.query.q, 80).trim().toLowerCase(); if (q.length < 3) return res.json({ students: [] });
    const digits = q.replace(/\D/g, ''), like = '%' + q.replace(/[%_]/g, '') + '%', dl = digits.length >= 4 ? '%' + digits + '%' : '%\u0001%';
    const users = (await pool.query("SELECT id, full_name, email, phone_number, assigned_to, created_at FROM users WHERE role='individual' AND (LOWER(COALESCE(full_name,'')) LIKE $1 OR LOWER(COALESCE(email,'')) LIKE $1 OR COALESCE(phone_number,'') LIKE $2)", [like, dl])).rows;
    const lds = (await pool.query("SELECT id, user_id, class_label, assigned_to FROM cd_leads WHERE user_id IS NOT NULL AND (LOWER(COALESCE(student_name,'')) LIKE $1 OR COALESCE(mobile,'') LIKE $2)", [like, dl])).rows;
    const all = [...users]; for (const l of lds) if (!all.some(u => u.id === l.user_id)) { const u = (await pool.query("SELECT id, full_name, email, phone_number, assigned_to, created_at FROM users WHERE id=$1 AND role='individual'", [l.user_id])).rows[0]; if (u) all.push(u); }
    const rows = []; for (const u of all.slice(0, 25)) { const l = (await pool.query('SELECT class_label, assigned_to FROM cd_leads WHERE user_id=$1 ORDER BY id DESC LIMIT 1', [u.id])).rows[0] || {}; rows.push({ ...u, class_label: l.class_label, lead_assigned: l.assigned_to }); }
    rows.sort((x, y) => new Date(y.created_at) - new Date(x.created_at));
    const mine = r => !isC(req) || r.assigned_to === req.user.userId || r.lead_assigned === req.user.userId;
    res.json({ students: rows.filter(mine).slice(0, 10).map(r => ({ id: r.id, name: r.full_name || r.email, email: r.email, phone: r.phone_number || '', classLabel: r.class_label || '' })) });
  }));
  router.post('/students/:id/reset-code', wrap(async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Bad student.' });
    if (isC(req)) { const r = (await pool.query("SELECT assigned_to FROM users WHERE id=$1", [req.params.id])).rows[0], l = (await pool.query("SELECT assigned_to FROM cd_leads WHERE user_id=$1 ORDER BY id DESC LIMIT 1", [req.params.id])).rows[0];
      if (!r || (r.assigned_to !== req.user.userId && (!l || l.assigned_to !== req.user.userId))) return res.status(404).json({ error: 'Student not found.' }); }
    await issueReset(req, res, req.params.id, 'u:' + req.params.id);
  }));
  router.get('/plans', wrap(async (req, res) => res.json({ plans: Object.values(PLANS).map(p => ({ key: p.key, name: p.name, classes: p.classes })), slots: SESSION_SLOTS, mail: mailConfigured() })));

  router.get('/leads/:key/detail', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const key = req.params.key, meta = (await pool.query('SELECT plan_key, note FROM lead_meta WHERE lead_key=$1', [key])).rows[0] || {};
    const out = { key, category: '', name: '', stage: 'fresh_lead', fields: [], contact: '', email: '', assignedTo: null, plan: null, note: meta.note || '', reports: {}, sessions: null };
    if (k.t === 'u') {
      const u = (await pool.query('SELECT id, full_name, email, phone_number, city, state, lead_status, assigned_to, created_at FROM users WHERE id=$1', [k.id])).rows[0];
      Object.assign(out, { category: 'individual', name: u.full_name || u.email, stage: normStage(u.lead_status), contact: u.phone_number || '', email: u.email || '', assignedTo: u.assigned_to, createdAt: u.created_at, classicUserId: u.id, loginUserId: u.id });
      out.fields = [['Location', [u.city, u.state].filter(Boolean).join(', ')]];
    } else if (k.t === 'm') {
      const m = (await pool.query('SELECT * FROM crm_leads WHERE id=$1', [Number(k.id)])).rows[0];
      Object.assign(out, { category: CRM_TYPES[m.lead_type] || 'crm_individual', cat: CATS.includes(m.lead_category) ? m.lead_category : OLDCAT[m.lead_category] || '', name: m.name, selfAssigned: !!(m.created_by && m.created_by === m.assigned_to), stage: normStage(m.status), contact: m.mobile || '', email: m.email || '', assignedTo: m.assigned_to, createdAt: m.created_at, crm: { contactPerson: m.contact_person || '', designation: m.designation || '', location: m.location || '', school: m.school || '', source: m.source || '', legacyOwner: m.legacy_owner || '', crmStatus: m.crm_status || '' }, editable: true });
      out.fields = [['Contact person', [m.contact_person, m.designation].filter(Boolean).join(', ')], ['Location', m.location], ['School / institution', m.school], ['Source', m.source], ['Earlier owner in NS CRM', m.legacy_owner], ['Lead notes', m.notes]];
    } else if (k.t === 's') {
      const s = (await pool.query('SELECT * FROM schools WHERE id=$1', [k.id])).rows[0];
      Object.assign(out, { category: 'teacher_wellness', name: s.name, stage: normStage(s.lead_status), contact: s.contact_phone || '', email: s.contact_email || '', assignedTo: s.assigned_to, createdAt: s.created_at, schoolId: s.id });
      out.fields = [['District / State', [s.district, s.state].filter(Boolean).join(', ')], ['Contact person', s.contact_name], ['School code', s.school_code]];
    } else {
      const l = (await pool.query('SELECT l.*, sc.name AS school_label FROM cd_leads l LEFT JOIN cd_schools sc ON sc.id=l.school_id WHERE l.id=$1', [Number(k.id)])).rows[0];
      Object.assign(out, { category: l.source === 'school' ? 'school_programme' : 'career_discovery', name: l.student_name || l.contact_name, stage: freeStage(normStage(l.status), hasAns(l.answers)), contact: l.mobile || '', email: l.email || '', assignedTo: l.assigned_to, createdAt: l.created_at, leadId: l.id, loginUserId: l.user_id || null });
      out.fields = [['Student ID', l.student_code], ['Registered on', l.created_at ? new Date(l.created_at).toISOString().slice(0, 10) : ''], ['Class on date of registration', l.reg_class || l.class_label], ['Class', l.class_label], ['School', l.school_label || l.school_name], ['Parent / contact', l.contact_name], ['Stream', l.stream], ['Source', l.source === 'school' ? 'School link' : l.source === 'manual' ? 'Added by staff' : 'Free career app']];
      if (l.answers) out.reports.free = '/career.html?review=lead:' + l.id;
      out.classBase = String(l.class_label || '').split('-')[0];
      out.studentCode = l.student_code || ''; out.registeredAt = l.created_at; out.regClass = l.reg_class || l.class_label || ''; out.schoolOrigin = !!l.school_id; out.schoolId = l.school_id || null; out.schoolCode = '';
      if (l.school_id) { const sc2 = (await pool.query('SELECT code, fee_per_student FROM cd_schools WHERE id=$1', [l.school_id])).rows[0]; if (sc2) { out.schoolCode = sc2.code; if (!isC(req)) out.schoolFee = sc2.fee_per_student == null ? null : Number(sc2.fee_per_student); } }
      out.accessFlags = { closed: !!l.access_closed_at, until: l.access_until || '', hold: !!l.retention_hold, dormant: !!l.dormant_at, purged: !!l.purged_at };
      if (!isC(req)) out.txns = (await pool.query('SELECT id, txn_date, kind, plan_key, amount, mode, reference, jv_no, invoice_no, note, file_name, recorded_by_name FROM cd_transactions WHERE lead_id=$1 ORDER BY txn_date DESC, id DESC', [l.id])).rows.map(t => ({ id: t.id, date: t.txn_date, kind: t.kind, plan: t.plan_key && PLANS[t.plan_key] ? PLANS[t.plan_key].name : '', amount: Number(t.amount), mode: t.mode || '', reference: t.reference || '', jvNo: t.jv_no || '', invoiceNo: t.invoice_no || '', note: t.note || '', hasFile: !!t.file_name, fileName: t.file_name || '', by: t.recorded_by_name || '' }));
      out.codes = (await pool.query('SELECT id, code, plan_key, status, uses, max_uses, note, created_at FROM cd_codes WHERE used_by_lead=$1 OR note LIKE $2 ORDER BY id DESC LIMIT 20', [l.id, '%[L' + l.id + ']%'])).rows.map(x => ({ id: x.id, code: x.code, plan: (planOf(x.plan_key) || {}).name || '', status: x.status, used: x.uses >= x.max_uses, createdAt: x.created_at }));
      const d = (await pool.query('SELECT * FROM cd_detailed WHERE lead_id=$1 ORDER BY id DESC LIMIT 1', [l.id])).rows[0];
      if (d) {
        out.paidDetailed = !!((d.plan_key && !/-SCHOOL$/.test(d.plan_key)) || d.code_id);
        const plan = planOf(d.plan_key); out.reports.detailed = { id: d.id, status: d.status, preview: ['approved', 'submitted'].includes(d.status) ? '/premium.html?preview=' + d.id : '' };
        if (plan) { out.access = accessState({ lead: l, detailed: d, plan, now: new Date() }); if (!isC(req)) out.quote = await upgradeQuote(pool, l, d); }
        if (plan) { out.plan = { key: plan.key, name: plan.name, level: plan.level, school: plan.level === 'School' }; out.sessions = { detailedId: d.id, status: d.status, journey: journey(plan, d.status, d.stages || {}), deliverables: deliverables(plan, d.status, d.stages || {}) }; }
      }
    }
    if (!out.plan && meta.plan_key && planOf(meta.plan_key)) out.plan = { key: meta.plan_key, name: planOf(meta.plan_key).name, manual: true };
    out.fields = out.fields.filter(f => f[1]);
    out.assignedName = out.assignedTo ? ((await staffList()).find(s => s.id === out.assignedTo) || {}).full_name || '' : '';
    out.comms = (await pool.query('SELECT id, type, direction, summary, body, created_by_name, created_at FROM lead_comms WHERE lead_key=$1 ORDER BY created_at DESC, id DESC LIMIT 300', [key])).rows;
    await ensureEv();
    out.events = (await pool.query('SELECT id, title, starts_at, notes, created_by_name, meet_link FROM lead_events WHERE lead_key=$1 ORDER BY starts_at DESC LIMIT 100', [key])).rows.map(e => ({ ...e, starts_at: wall(e.starts_at) }));
    out.client = k.t === 'c' ? (out.category === 'school_programme' ? 'school' : out.paidDetailed ? 'paid' : 'free') : k.t === 'u' ? 'free' : '';
    if (k.t !== 'm') { const v = (await pool.query('SELECT subcategory FROM lead_meta WHERE lead_key=$1', [key])).rows[0]?.subcategory; out.cat = CATS.includes(v) ? v : k.t === 's' ? 'TW' : out.category === 'school_programme' ? 'SPS' : 'LC'; }
    out.cats = CATS;
    out.contacts = (await pool.query('SELECT id, name, designation, phone, email FROM lead_contacts WHERE lead_key=$1 ORDER BY id', [key])).rows;
    out.priority = (await pool.query('SELECT priority FROM lead_meta WHERE lead_key=$1', [key])).rows[0]?.priority || (k.t === 'm' ? (await pool.query('SELECT priority FROM crm_leads WHERE id=$1', [Number(k.id)])).rows[0]?.priority : '') || '';
    // one timeline: status changes, transfers, communications and calendar events, newest first
    const acts = (await pool.query('SELECT kind, from_value, to_value, text, by_name, created_at FROM lead_timeline WHERE lead_key=$1 ORDER BY created_at DESC, id DESC LIMIT 300', [key])).rows;
    out.timeline = [
      ...acts.map(a => ({ at: a.created_at, kind: a.kind, by: a.by_name || '', title: a.kind === 'status' ? 'Stage: ' + stageName(a.from_value) + ' to ' + stageName(a.to_value) : a.kind === 'transfer' ? 'Handed over: ' + (a.from_value || '—') + ' to ' + (a.to_value || '—') : a.kind === 'created' ? 'Lead created' : a.kind === 'email' ? 'Email sent' : a.kind === 'category' ? 'Category: ' + (a.from_value || '—') + ' to ' + (a.to_value || '—') : 'Note', text: a.text || '' })),
      ...out.comms.map(c => ({ at: c.created_at, kind: c.type, by: c.created_by_name || '', title: c.summary || c.type, text: c.type === 'email' ? '' : String(c.body || '').slice(0, 400) })),
      ...out.events.map(e => ({ at: e.starts_at, kind: 'event', by: e.created_by_name || '', title: 'Calendar: ' + e.title, text: e.notes || '' }))
    ].filter(x => x.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 200);
    out.chatOn = true; out.priorities = CRM_PRIORITY;
    out.assessOptions = ASSESS_STAGES.map(a => ({ code: a[0], label: a[1] })); out.assessStatuses = ASSESS_STATUS;
    out.assessIds = (await pool.query('SELECT id, client_id, stage_label, status, issued_by_name, created_at FROM lead_assessment_ids WHERE lead_key=$1 ORDER BY id', [key])).rows;
    out.mail = mailConfigured(); out.canTransfer = !isC(req);
    res.json(out);
  }));

  router.post('/leads/:key/comms', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const b = req.body || {}, type = COMM_TYPES.includes(b.type) ? b.type : 'note', dir = b.direction === 'in' ? 'in' : 'out', summary = cut(b.summary, 200).trim();
    if (!summary) return res.status(400).json({ error: 'Add a short summary of what was communicated.' });
    const r = (await pool.query('INSERT INTO lead_comms (lead_key,type,direction,summary,body,created_by,created_by_name) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [req.params.key, type, dir, summary, cut(b.body, 5000), req.user.userId, await myName(req)])).rows[0];
    res.json({ ok: true, id: r.id });
  }));
  router.delete('/leads/:key/comms/:id', adminOnly, wrap(async (req, res) => {
    if (!(await gate(req, res))) return;
    await pool.query('DELETE FROM lead_comms WHERE id=$1 AND lead_key=$2', [Number(req.params.id), req.params.key]); res.json({ ok: true });
  }));

  // Email the lead from NavaSetu's address; the message is saved in the communication log
  // The files staff can attach: the team resource library (EduWatch & Resources). Sizes only, never the file data.
  router.get('/mail/status', adminOnly, wrap(async (req, res) => {
    await mailLoad(); const c = (await pool.query('SELECT email FROM mail_conn WHERE id=1')).rows[0];
    res.json({ configured: mailConfigured(), route: mailRoute(), hasClient: !!(process.env.GMAIL_OAUTH_CLIENT_ID && process.env.GMAIL_OAUTH_CLIENT_SECRET), fromEnv: !!process.env.GMAIL_OAUTH_REFRESH_TOKEN, account: c ? c.email : '', redirectUri: redirectUri(req) });
  }));
  router.get('/mail/google/start', adminOnly, wrap(async (req, res) => {
    if (!(process.env.GMAIL_OAUTH_CLIENT_ID && process.env.GMAIL_OAUTH_CLIENT_SECRET)) return res.status(503).json({ error: 'Add GMAIL_OAUTH_CLIENT_ID and GMAIL_OAUTH_CLIENT_SECRET in Railway first.' });
    const state = jwt.sign({ purpose: 'mailconn', userId: req.user.userId }, process.env.JWT_SECRET, { expiresIn: '10m' });
    const q = new URLSearchParams({ client_id: process.env.GMAIL_OAUTH_CLIENT_ID, redirect_uri: redirectUri(req), response_type: 'code', scope: 'openid email https://www.googleapis.com/auth/gmail.send', access_type: 'offline', prompt: 'consent', login_hint: 'navasetuinitiatives@gmail.com', state });
    res.json({ url: 'https://accounts.google.com/o/oauth2/v2/auth?' + q });
  }));
  router.delete('/mail/google', adminOnly, wrap(async (req, res) => { await mailEnsure(); await pool.query('DELETE FROM mail_conn WHERE id=1'); setStoredRefresh(''); res.json({ ok: true }); }));
  router.post('/mail/test', adminOnly, wrap(async (req, res) => {
    const to = String((req.body && req.body.to) || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return res.status(400).json({ error: 'Enter a valid email address to send the test to.' });
    try { await sendLeadMail({ to, subject: 'NavaSetu app: test email', text: 'This is a test email from the NavaSetu app. If you can read it, email sending is working.' }); }
    catch (e) { return res.status(e.code === 'not_configured' ? 503 : 502).json({ error: e.message }); }
    res.json({ ok: true });
  }));
  router.get('/mail/attachments', wrap(async (req, res) => {
    const rows = (await pool.query('SELECT id,title,file_name,size_bytes,mime FROM cd_resources ORDER BY created_at DESC, id DESC LIMIT 200')).rows;
    res.json({ files: rows.map(r => ({ id: r.id, title: r.title, name: r.file_name, size: Number(r.size_bytes) || 0, mime: r.mime || 'application/pdf' })), configured: mailConfigured(), route: mailRoute() });
  }));
  router.post('/leads/:key/email', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const b = req.body || {}, list = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(/[,;\s]+/)).map(x => cut(x, 200).trim()).filter(Boolean))].slice(0, 10);
    const to = list(b.to), cc = list(b.cc), bcc = list(b.bcc), subject = cut(b.subject, 200).trim(), body = cut(b.body, 8000).trim();
    if (!to.length || [...to, ...cc, ...bcc].some(x => !EMAILRE.test(x))) return res.status(400).json({ error: 'One of the email addresses does not look right.' });
    if (!subject || !body) return res.status(400).json({ error: 'Add a subject and a message.' });
    const ids = [...new Set((Array.isArray(b.attachmentIds) ? b.attachmentIds : []).map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 6);
    const attachments = []; let total = 0;
    const fname = (n, mime) => { let f = String(n || 'Attachment').replace(/[^\w. -]/g, '_').slice(0, 100); if (!/\.[A-Za-z0-9]{2,4}$/.test(f)) f += mime === 'image/png' ? '.png' : mime === 'image/jpeg' ? '.jpg' : '.pdf'; return f; };
    for (const id of ids) {
      const f = (await pool.query('SELECT file_name,title,data,mime FROM cd_resources WHERE id=$1', [id])).rows[0];
      if (!f) return res.status(400).json({ error: 'One of the attachments is no longer in the resource library.' });
      const mime = f.mime || 'application/pdf';
      total += Math.floor(String(f.data || '').length * 0.75); attachments.push({ filename: fname(f.file_name || f.title, mime), mime, base64: f.data });
    }
    // files picked from the person's own computer (PDF, images, Word, Excel)
    const OKMIME = ['application/pdf', 'image/png', 'image/jpeg', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/plain'];
    for (const u of (Array.isArray(b.uploads) ? b.uploads : []).slice(0, 4)) {
      const data = String((u && u.data) || '').replace(/^data:[^,]*,/, ''), mime = String((u && u.mime) || '');
      if (!OKMIME.includes(mime) || !/^[A-Za-z0-9+/=\s]+$/.test(data.slice(0, 400))) return res.status(400).json({ error: 'That file type cannot be attached. Use PDF, image, Word or Excel.' });
      total += Math.floor(data.length * 0.75); attachments.push({ filename: fname(u.name, mime), mime, base64: data.replace(/\s/g, '') });
    }
    if (total > MAX_ATTACH_BYTES) return res.status(400).json({ error: 'The attachments add up to more than 18 MB. Attach fewer files.' });
    try { await sendLeadMail({ to, cc, bcc, subject, text: body, attachments }); }
    catch (e) { return res.status(e.code === 'not_configured' ? 503 : 502).json({ error: e.message }); }
    const names = attachments.map(a => a.filename);
    await pool.query("INSERT INTO lead_comms (lead_key,type,direction,summary,body,created_by,created_by_name) VALUES ($1,'email','out',$2,$3,$4,$5)", [req.params.key, 'Email: ' + subject + (names.length ? ' (' + names.length + ' attached)' : ''), 'To: ' + to.join(', ') + (cc.length ? '\nCc: ' + cc.join(', ') : '') + (bcc.length ? '\nBcc: ' + bcc.join(', ') : '') + '\nSubject: ' + subject + (names.length ? '\nAttachments: ' + names.join(', ') : '') + '\n\n' + body, req.user.userId, await myName(req)]);
    res.json({ ok: true, attached: names.length });
  }));

  /* ---------- CRM-style leads: add, edit, priority, extra contacts ---------- */
  const TYPES = Object.keys(CRM_TYPES), clean = (v, n) => cut(v, n).trim();
  router.post('/leads', wrap(async (req, res) => {
    const b = req.body || {}, name = clean(b.name, 160);
    if (!name) return res.status(400).json({ error: 'Add the lead name.' });
    const sub = CATS.includes(b.category) ? b.category : null, type = catKind(sub);
    const email = clean(b.email, 200); if (email && !EMAILRE.test(email)) return res.status(400).json({ error: 'That email address does not look right.' });
    const mob = clean(b.mobile, 30), me = req.user.userId, mine = isC(req) ? me : (/^[0-9a-f-]{36}$/i.test(b.assignedTo || '') ? b.assignedTo : null);
    const st = STAGE_KEYS.includes(b.stage) ? b.stage : SCH_CATS.includes(sub) ? 'identified' : 'fresh_lead', pr = CRM_PRIORITY.includes(b.priority) ? b.priority : null;
    const r = (await pool.query('INSERT INTO crm_leads (lead_type,lead_category,name,contact_person,designation,mobile,email,location,school,notes,status,priority,assigned_to,source,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id', [type, sub, name, clean(b.contactPerson, 120) || null, clean(b.designation, 120) || null, mob || null, email || null, clean(b.location, 160) || null, clean(b.school, 160) || null, clean(b.notes, 2000) || null, st, pr, mine, clean(b.source, 60) || 'Manual', me])).rows[0];
    await logAct('m:' + r.id, 'created', '', '', 'Lead added by hand', await myName(req));
    res.json({ ok: true, key: 'm:' + r.id });
  }));
  router.put('/leads/:key/profile', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    if (k.t !== 'm') return res.status(400).json({ error: 'Only added leads can be edited here.' });
    const b = req.body || {}, name = clean(b.name, 160); if (!name) return res.status(400).json({ error: 'The lead needs a name.' });
    const email = clean(b.email, 200); if (email && !EMAILRE.test(email)) return res.status(400).json({ error: 'That email address does not look right.' });
    const sub = CATS.includes(b.category) ? b.category : null, type = catKind(sub);
    const old = (await pool.query('SELECT lead_category FROM crm_leads WHERE id=$1', [Number(k.id)])).rows[0] || {};
    await pool.query('UPDATE crm_leads SET lead_type=$1,lead_category=$2,name=$3,contact_person=$4,designation=$5,mobile=$6,email=$7,location=$8,school=$9,notes=$10,updated_at=now() WHERE id=$11', [type, sub, name, clean(b.contactPerson, 120) || null, clean(b.designation, 120) || null, clean(b.mobile, 30) || null, email || null, clean(b.location, 160) || null, clean(b.school, 160) || null, clean(b.notes, 2000) || null, Number(k.id)]);
    if ((old.lead_category || '') !== (sub || '')) await logAct(req.params.key, 'category', old.lead_category, sub, '', await myName(req));
    res.json({ ok: true });
  }));
  router.put('/leads/:key/category', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const sub = (req.body || {}).category || ''; if (sub && !CATS.includes(sub)) return res.status(400).json({ error: 'Unknown category.' });
    let old = '';
    if (k.t === 'm') { old = ((await pool.query('SELECT lead_category FROM crm_leads WHERE id=$1', [Number(k.id)])).rows[0] || {}).lead_category || ''; await pool.query('UPDATE crm_leads SET lead_category=$1, lead_type=$2, updated_at=now() WHERE id=$3', [sub || null, catKind(sub), Number(k.id)]); }
    else { old = ((await pool.query('SELECT subcategory FROM lead_meta WHERE lead_key=$1', [req.params.key])).rows[0] || {}).subcategory || ''; await pool.query('INSERT INTO lead_meta (lead_key,subcategory,updated_at) VALUES ($1,$2,now()) ON CONFLICT (lead_key) DO UPDATE SET subcategory=EXCLUDED.subcategory, updated_at=now()', [req.params.key, sub || null]); }
    if (old !== sub) await logAct(req.params.key, 'category', old, sub, '', await myName(req));
    res.json({ ok: true });
  }));
  router.put('/leads/:key/priority', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const pr = CRM_PRIORITY.includes((req.body || {}).priority) ? req.body.priority : null;
    await pool.query('INSERT INTO lead_meta (lead_key,priority,updated_at) VALUES ($1,$2,now()) ON CONFLICT (lead_key) DO UPDATE SET priority=EXCLUDED.priority, updated_at=now()', [req.params.key, pr]);
    if (k.t === 'm') await pool.query('UPDATE crm_leads SET priority=$1 WHERE id=$2', [pr, Number(k.id)]);
    res.json({ ok: true });
  }));
  router.post('/leads/:key/contacts', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const b = req.body || {}, name = clean(b.name, 120); if (!name) return res.status(400).json({ error: 'Add the person\'s name.' });
    const email = clean(b.email, 200); if (email && !EMAILRE.test(email)) return res.status(400).json({ error: 'That email address does not look right.' });
    await pool.query('INSERT INTO lead_contacts (lead_key,name,designation,phone,email) VALUES ($1,$2,$3,$4,$5)', [req.params.key, name, clean(b.designation, 120) || null, clean(b.phone, 30) || null, email || null]);
    res.json({ ok: true });
  }));
  router.delete('/leads/:key/contacts/:id', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    await pool.query('DELETE FROM lead_contacts WHERE id=$1 AND lead_key=$2', [Number(req.params.id) || 0, req.params.key]);
    res.json({ ok: true });
  }));

  // Client IDs for the NavaSetu assessment dashboard. Issued here, linked to the dashboard later.
  router.post('/leads/:key/assessment-ids', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const st = ASSESS_STAGES.find(a => a[0] === (req.body || {}).stage); if (!st) return res.status(400).json({ error: 'Choose a class or career stage.' });
    const by = await myName(req); let id = null;
    for (let i = 0; i < 5 && !id; i++) {
      const n = Number((await pool.query('SELECT COUNT(*)::int AS n FROM lead_assessment_ids WHERE stage_code=$1', [st[0]])).rows[0].n) + 1 + i;
      const cid = 'NS' + st[0] + '-' + String(n).padStart(4, '0');
      try { await pool.query('INSERT INTO lead_assessment_ids (lead_key,client_id,stage_code,stage_label,status,issued_by_name) VALUES ($1,$2,$3,$4,$5,$6)', [req.params.key, cid, st[0], st[1], ASSESS_STATUS[0], by]); id = cid; } catch (e) { if (!/duplicate|unique/i.test(String(e.message))) throw e; }
    }
    if (!id) return res.status(500).json({ error: 'Could not issue an ID. Please try again.' });
    await logAct(req.params.key, 'note', '', '', 'Client ID issued: ' + id + ' (' + st[1] + ')', by);
    res.json({ ok: true, clientId: id });
  }));
  router.put('/leads/:key/assessment-ids/:id', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const status = (req.body || {}).status; if (!ASSESS_STATUS.includes(status)) return res.status(400).json({ error: 'Unknown status.' });
    await pool.query('UPDATE lead_assessment_ids SET status=$1 WHERE id=$2 AND lead_key=$3', [status, Number(req.params.id) || 0, req.params.key]);
    res.json({ ok: true });
  }));

  // Google Meet link on an appointment (optional). Column added on first use; Railway does not run migrations.
  let evCol; const ensureEv = async () => { if (!evCol) evCol = pool.query('ALTER TABLE lead_events ADD COLUMN IF NOT EXISTS meet_link TEXT').catch(() => { evCol = null; }); await evCol; };
  const meetOf = v => { const t = String(v || '').trim(); if (!t) return ''; const m = /^(?:https?:\/\/)?(meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3})(?:[/?#]\S*)?$/i.exec(t); return m ? 'https://' + m[1].toLowerCase() : null; };
  router.post('/leads/:key/events', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const b = req.body || {}, title = cut(b.title, 160).trim(), when = String(b.startsAt || '');
    if (!title || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(when) || isNaN(new Date(when))) return res.status(400).json({ error: 'Add a title and a date and time.' });
    const meet = meetOf(b.meetLink); if (meet === null) return res.status(400).json({ error: 'That does not look like a Google Meet link. It should look like https://meet.google.com/abc-defg-hij' });
    await ensureEv();
    await pool.query('INSERT INTO lead_events (lead_key,title,starts_at,notes,created_by,created_by_name,meet_link) VALUES ($1,$2,$3,$4,$5,$6,$7)', [req.params.key, title, when.slice(0, 16).replace('T', ' '), cut(b.notes, 1000), req.user.userId, await myName(req), meet || null]);
    res.json({ ok: true });
  }));
  router.put('/leads/:key/events/:id/meet', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const meet = meetOf((req.body || {}).meetLink); if (meet === null) return res.status(400).json({ error: 'That does not look like a Google Meet link. It should look like https://meet.google.com/abc-defg-hij' });
    await ensureEv();
    await pool.query('UPDATE lead_events SET meet_link=$1 WHERE id=$2 AND lead_key=$3', [meet || null, Number(req.params.id), req.params.key]); res.json({ ok: true });
  }));
  router.delete('/leads/:key/events/:id', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    await pool.query('DELETE FROM lead_events WHERE id=$1 AND lead_key=$2', [Number(req.params.id), req.params.key]); res.json({ ok: true });
  }));
  // Upcoming events for the Calendar tab (a counsellor sees only events on their own leads)
  router.get('/events', wrap(async (req, res) => {
    await ensureEv();
    const rows = (await pool.query('SELECT id, lead_key, title, starts_at, notes, meet_link FROM lead_events ORDER BY starts_at DESC LIMIT 500')).rows;
    const leads = await allLeads(req), mine = isC(req) ? new Set(leads.map(l => l.key)) : null, names = new Map(leads.map(l => [l.key, l.name]));
    const out = rows.filter(r => !mine || mine.has(r.lead_key)).map(r => ({ ...r, starts_at: wall(r.starts_at), leadName: names.get(r.lead_key) || '' }));
    // confirmed counselling sessions show on the calendar too
    const ds = (await pool.query("SELECT d.lead_id, d.plan_key, d.stages FROM cd_detailed d WHERE d.stages IS NOT NULL")).rows;
    for (const d of ds) { const key = 'c:' + d.lead_id, plan = planOf(d.plan_key); if (!plan || !names.has(key)) continue;
      for (const j of journey(plan, 'approved', d.stages || {})) if (j.manual && j.status === 'scheduled' && j.at) {
        const m = /^(\d+):\d+ (am|pm|noon)/.exec(j.slot || ''); let h = m ? Number(m[1]) : 10; if (m && m[2] === 'pm' && h < 12) h += 12;
        out.push({ id: 's' + d.lead_id + j.key, lead_key: key, title: j.label, starts_at: j.at + 'T' + String(h).padStart(2, '0') + ':00:00', notes: j.slot || '', leadName: names.get(key), session: true }); } }
    res.json({ events: out });
  }));

  router.put('/leads/:key/plan', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    const pk = (req.body || {}).planKey || null; if (pk && !planOf(pk)) return res.status(400).json({ error: 'Unknown plan.' });
    await pool.query('INSERT INTO lead_meta (lead_key,plan_key,updated_at) VALUES ($1,$2,now()) ON CONFLICT (lead_key) DO UPDATE SET plan_key=EXCLUDED.plan_key, updated_at=now()', [req.params.key, pk]); res.json({ ok: true });
  }));
  router.put('/leads/:key/note', wrap(async (req, res) => {
    const k = await guard(req, res); if (!k) return;
    await pool.query('INSERT INTO lead_meta (lead_key,note,updated_at) VALUES ($1,$2,now()) ON CONFLICT (lead_key) DO UPDATE SET note=EXCLUDED.note, updated_at=now()', [req.params.key, cut((req.body || {}).note, 4000)]); res.json({ ok: true });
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
    else if (k.t === 'm') await pool.query('DELETE FROM crm_leads WHERE id=$1', [Number(k.id)]);
    else await purgeTeacherSchool(k.id);
    for (const q of ['lead_comms', 'lead_events', 'lead_meta', 'lead_contacts', 'lead_timeline', 'lead_assessment_ids']) await attempt([`DELETE FROM ${q} WHERE lead_key=$1`, [req.params.key]]);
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
  // A Learning Curve school; ?students=1 also removes the children who joined through its link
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
