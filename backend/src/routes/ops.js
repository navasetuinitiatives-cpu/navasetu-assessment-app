// Operations: WhatsApp message templates and the school-leads mini CRM.
// Admins see everything. A counsellor sees (and can add to) only the school leads assigned to them.
import express from 'express';
import crypto from 'crypto';
import { requireAuth } from '../middleware/auth.js';
import { needDeletePw } from '../utils/deletePw.js';

const s = (v, n) => String(v == null ? '' : v).slice(0, n);
const digits = v => String(v || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').slice(-10);
export const SL_STATUSES = [['new', 'New'], ['contacted', 'Contacted'], ['meeting', 'Meeting fixed'], ['proposal', 'Proposal sent'], ['won', 'Won'], ['lost', 'Lost']];
const SL_KEYS = SL_STATUSES.map(x => x[0]);
const SIGN = '\n\nWarm regards,\n{counsellor}\nNavaSetu Initiatives\nWhatsApp 8448835109 | Call 8556840001\nwww.navasetu.online';

// Starter templates, loaded once when the table is empty. Admins can edit, add or delete them afterwards.
export const SEED = [
  ['Intro and process: Classes VIII-X (Foundation Builder)', 'parent', '810', 1,
    'Dear {parent},\n\nGreetings from NavaSetu Initiatives.\n\nThank you for your interest in career guidance for {child} (Class {class}). Our *Foundation Builder* programme helps children in Classes VIII to X understand their strengths, interests and learning style, and choose subjects and a stream with confidence.\n\n*How it works*\n1. Free Career Discovery: {child} answers a short online questionnaire and gets a free report: {assessment_link}\n2. Detailed assessment: a deeper psychometric assessment and a detailed report, reviewed by a counsellor before release\n3. Counselling: a parent-student session to explain the report\n4. Follow-up and roadmap (in the higher plans)\n\n*Plans (including 18% GST)*\nDiscover: Rs 1,999\nExplore: Rs 3,999\nNavigate: Rs 5,999\n\nReply here to choose a plan or to book a free consultation.' + SIGN],
  ['Intro and process: Classes XI-XII (Career Compass)', 'parent', '1112', 2,
    'Dear {parent},\n\nGreetings from NavaSetu Initiatives.\n\nThank you for your interest in career guidance for {child} (Class {class}). Our *Career Compass* programme helps Class XI and XII students choose the right career path, course and college, with expert counselling at every step.\n\n*How it works*\n1. Free Career Discovery: {child} answers a short online questionnaire and gets a free report: {assessment_link}\n2. Detailed assessment: a complete psychometric assessment and a detailed report, reviewed by a counsellor before release\n3. Counselling: a 60-minute parent-student session on careers, courses and entrance pathways\n4. Follow-up, shortlisting and roadmap (in the higher plans)\n\n*Plans (including 18% GST)*\nDiscover: Rs 1,999\nExplore: Rs 4,999\nNavigate: Rs 7,999\n\nReply here to choose a plan or to book a free consultation.' + SIGN],
  ['Send access code', 'parent', 'all', 3,
    'Dear {parent},\n\nThank you for choosing NavaSetu. Here is the access code for {child}:\n\n*{code}*\n\nHow to start:\n1. Open {assessment_link}\n2. Register (or log in) and enter the code when asked\n3. {child} completes the assessment in one sitting, in a quiet place, with honest answers\n\nOnce submitted, your counsellor reviews the report before it is released. We will inform you as soon as it is ready.' + SIGN],
  ['Free consultation slot confirmed', 'parent', 'all', 4,
    'Dear {parent},\n\nYour free consultation for {child} (Class {class}) is confirmed.\n\nDate: {date}\nTime: {slot}\nJoin: {meet_link}\n\nPlease keep {child} present and have the free Career Discovery report handy. If you need to change the time, just reply here.' + SIGN],
  ['Session reminder', 'parent', 'all', 5,
    'Dear {parent},\n\nA gentle reminder: your counselling session for {child} is on {date}, {slot}.\n\nJoin: {meet_link}\n\nPlease be ready 5 minutes early.' + SIGN],
  ['Paid session slot confirmed', 'parent', 'all', 6,
    'Dear {parent},\n\nYour counselling session for {child} (Class {class}) is confirmed.\n\nDate: {date}\nTime: {slot}\nJoin: {meet_link}\n\nThe slot is now locked. If you need to reschedule, please let us know here; each session can be rescheduled twice.' + SIGN],
  ['Reschedule confirmed', 'parent', 'all', 7,
    'Dear {parent},\n\nAs requested, the session for {child} has been moved.\n\nNew date: {date}\nNew time: {slot}\nJoin: {meet_link}' + SIGN],
  ['Report ready', 'parent', 'all', 8,
    'Dear {parent},\n\n{child}\'s detailed career report has been reviewed and is ready. Please log in to see the report and the personal dashboard: {assessment_link}\n\nWe will walk you through it in the counselling session. Reply here to book a slot.' + SIGN],
  ['Gentle follow-up (no reply)', 'parent', 'all', 9,
    'Dear {parent},\n\nJust following up on career guidance for {child} (Class {class}). If you have any questions, or would like a free consultation to understand which plan suits {child}, we are happy to help.\n\nWe are here whenever you are ready.' + SIGN],
  ['School: send the student link (single link)', 'school', 'all', 20,
    'Dear {contact},\n\nGreetings from NavaSetu Initiatives. Thank you for partnering with {school} for the Career Discovery activity.\n\nPlease share this one link with your students of Classes {classes}. Each student chooses their class while registering:\n\n{link}\n\nThe activity takes about 30-40 minutes. Students register with their class, section and roll number, and answer on a phone or computer. A consolidated school report follows once the activity is complete.' + SIGN],
  ['School: send class-wise links', 'school', 'all', 21,
    'Dear {contact},\n\nGreetings from NavaSetu Initiatives. Thank you for partnering with {school} for the Career Discovery activity.\n\nPlease share the link for each class with the students of that class:\n\n{links}\n\nThe activity takes about 30-40 minutes on a phone or computer. A consolidated school report follows once the activity is complete.' + SIGN],
  ['School: participation reminder', 'school', 'all', 22,
    'Dear {contact},\n\nA quick update on the Career Discovery activity at {school}: {done} of {total} students have completed it so far.\n\nCould you please remind the remaining students to finish by {date}? The link is:\n\n{link}' + SIGN],
  ['School: report ready', 'school', 'all', 23,
    'Dear {contact},\n\nThe Career Discovery report for {school} is ready. It carries the class-wise findings and our recommendations for the school. We would be glad to walk you through it. May we fix a short call?' + SIGN]
];

export function createOpsRouter(pool) {
  const router = express.Router();
  const wrap = f => (req, res) => f(req, res).catch(e => { console.error('ops:', e); res.status(500).json({ error: 'Something went wrong.' }); });
  const fail = (res, st, msg) => res.status(st).json({ error: msg });
  const staff = (req, res, next) => (['platform_admin', 'counsellor'].includes(req.user.role) ? next() : fail(res, 403, 'Staff access required.'));
  const isC = req => req.user.role === 'counsellor';
  const adminOnly = (req, res, next) => (req.user.role === 'platform_admin' ? next() : fail(res, 403, 'Only an administrator can do this.'));
  router.use(requireAuth, staff);
  const myName = async req => ((await pool.query('SELECT full_name FROM users WHERE id=$1', [req.user.userId])).rows[0] || {}).full_name || 'NavaSetu team';

  /* ---------------- templates ---------------- */
  async function seedTemplates() {
    if (Number((await pool.query('SELECT COUNT(*) AS n FROM cd_templates')).rows[0].n) > 0) return;
    for (const [title, category, group, order, body] of SEED) await pool.query('INSERT INTO cd_templates (title,category,class_group,body,sort_order) VALUES ($1,$2,$3,$4,$5)', [title, category, group, body, order]);
  }
  const tOut = r => ({ id: r.id, title: r.title, category: r.category, classGroup: r.class_group, body: r.body, order: r.sort_order });
  router.get('/templates', wrap(async (req, res) => {
    await seedTemplates();
    res.json({ templates: (await pool.query('SELECT * FROM cd_templates ORDER BY sort_order, id')).rows.map(tOut) });
  }));
  const tBody = b => ({ title: s(b.title, 120).trim(), category: b.category === 'school' ? 'school' : 'parent', group: ['810', '1112', 'all'].includes(b.classGroup) ? b.classGroup : 'all', body: s(b.body, 3000).trim(), order: Number.isFinite(Number(b.order)) ? Math.round(Number(b.order)) : 100 });
  router.post('/templates', adminOnly, wrap(async (req, res) => {
    const t = tBody(req.body || {}); if (t.title.length < 3 || t.body.length < 10) return fail(res, 400, 'Please give the template a title and some text.');
    const r = await pool.query('INSERT INTO cd_templates (title,category,class_group,body,sort_order) VALUES ($1,$2,$3,$4,$5) RETURNING id', [t.title, t.category, t.group, t.body, t.order]);
    res.json({ ok: true, id: r.rows[0].id });
  }));
  router.put('/templates/:id', adminOnly, wrap(async (req, res) => {
    const t = tBody(req.body || {}); if (t.title.length < 3 || t.body.length < 10) return fail(res, 400, 'Please give the template a title and some text.');
    await pool.query('UPDATE cd_templates SET title=$2, category=$3, class_group=$4, body=$5, sort_order=$6, updated_at=CURRENT_TIMESTAMP WHERE id=$1', [Number(req.params.id), t.title, t.category, t.group, t.body, t.order]);
    res.json({ ok: true });
  }));
  router.delete('/templates/:id', adminOnly, wrap(async (req, res) => {
    if (!(await needDeletePw(pool, req, res))) return;
    await pool.query('DELETE FROM cd_templates WHERE id=$1', [Number(req.params.id)]); res.json({ ok: true });
  }));

  /* ---------------- school leads ---------------- */
  const out = (r, names) => ({ id: r.id, school: r.school, city: r.city || '', state: r.state || '', board: r.board || '', contact: r.contact_name || '', designation: r.designation || '', phone: r.phone || '', whatsapp: r.whatsapp || '', email: r.email || '', status: r.status, nextFollowUp: r.next_follow_up || '', assignedTo: r.assigned_to || null, assignedName: r.assigned_to ? (names.get(r.assigned_to) || '') : '', source: r.source || '', note: r.note || '', schoolId: r.school_id || null, createdAt: r.created_at, updatedAt: r.updated_at, contacts: Array.isArray(r.contacts) ? r.contacts : [] });
  const staffNames = async () => new Map((await pool.query("SELECT id, full_name FROM users WHERE role IN ('counsellor','platform_admin')")).rows.map(u => [u.id, u.full_name]));
  const canSee = (req, r) => !!r && (!isC(req) || r.assigned_to === req.user.userId);
  const load = async id => (await pool.query('SELECT * FROM cd_school_leads WHERE id=$1', [Number(id)])).rows[0];
  const addLog = async (id, kind, text, by) => pool.query('INSERT INTO cd_school_lead_log (lead_id,kind,text,by_name) VALUES ($1,$2,$3,$4)', [id, kind, s(text, 2000), by]);

  router.get('/school-leads', wrap(async (req, res) => {
    const q = req.query || {}, p = [], w = [];
    if (isC(req)) { p.push(req.user.userId); w.push('assigned_to=$' + p.length); }
    else if (/^[0-9a-f-]{36}$/i.test(q.counsellor || '')) { p.push(q.counsellor); w.push('assigned_to=$' + p.length); }
    if (SL_KEYS.includes(q.status)) { p.push(q.status); w.push('status=$' + p.length); }
    if (/^\d+$/.test(String(q.schoolId || ''))) { p.push(Number(q.schoolId)); w.push('school_id=$' + p.length); }
    let rows = (await pool.query('SELECT * FROM cd_school_leads' + (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY updated_at DESC, id DESC LIMIT 2000', p)).rows;
    const t = s(q.q, 60).toLowerCase().trim(); if (t) rows = rows.filter(r => [r.school, r.city, r.contact_name, r.phone, r.whatsapp, r.email].some(x => String(x || '').toLowerCase().includes(t)));
    const names = await staffNames(), today = new Date().toISOString().slice(0, 10);
    const counts = Object.fromEntries(SL_KEYS.map(k => [k, 0])); rows.forEach(r => { if (counts[r.status] != null) counts[r.status]++; });
    res.json({ statuses: SL_STATUSES.map(([key, label]) => ({ key, label })), leads: rows.map(r => ({ ...out(r, names), due: !!r.next_follow_up && r.next_follow_up <= today && !['won', 'lost'].includes(r.status) })), counts, dueCount: rows.filter(r => r.next_follow_up && r.next_follow_up <= today && !['won', 'lost'].includes(r.status)).length });
  }));
  const body = b => ({ school: s(b.school, 140).trim(), city: s(b.city, 60).trim(), state: s(b.state, 60).trim(), board: s(b.board, 30).trim(), contact: s(b.contact, 100).trim(), designation: s(b.designation, 60).trim(), phone: digits(b.phone), whatsapp: digits(b.whatsapp), email: s(b.email, 120).trim(), source: s(b.source, 60).trim(), note: s(b.note, 2000).trim(), next: /^\d{4}-\d{2}-\d{2}$/.test(String(b.nextFollowUp || '')) ? String(b.nextFollowUp) : '' });
  router.post('/school-leads', wrap(async (req, res) => {
    const b = req.body || {}, x = body(b);
    if (x.school.length < 3) return fail(res, 400, 'Please enter the school name.');
    if (x.phone && x.phone.length !== 10) return fail(res, 400, 'The phone number should be 10 digits.');
    if (x.whatsapp && x.whatsapp.length !== 10) return fail(res, 400, 'The WhatsApp number should be 10 digits.');
    const owner = isC(req) ? req.user.userId : (/^[0-9a-f-]{36}$/i.test(b.assignedTo || '') ? b.assignedTo : null);
    const r = (await pool.query('INSERT INTO cd_school_leads (school,city,state,board,contact_name,designation,phone,whatsapp,email,next_follow_up,assigned_to,source,note,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id', [x.school, x.city, x.state, x.board, x.contact, x.designation, x.phone, x.whatsapp || x.phone, x.email, x.next || null, owner, x.source, x.note, req.user.userId])).rows[0];
    await addLog(r.id, 'created', 'School lead added.', await myName(req));
    res.json({ ok: true, id: r.id });
  }));
  // Extra contacts for a school (another head, a coordinator, an accounts person...): name, designation, mobile, email
  router.put('/school-leads/:id/contacts', wrap(async (req, res) => {
    const cur = await load(req.params.id); if (!canSee(req, cur)) return fail(res, 404, 'Not found');
    const list = Array.isArray((req.body || {}).contacts) ? req.body.contacts.slice(0, 15) : [], clean = [];
    for (const c of list) {
      const name = String(c.name || '').trim().slice(0, 80), phone = String(c.phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').slice(0, 10), email = String(c.email || '').trim().slice(0, 120), designation = String(c.designation || '').trim().slice(0, 80);
      if (!name && !phone && !email) continue;
      if (!name) return fail(res, 400, 'Please enter a name for each extra contact.');
      if (phone && phone.length !== 10) return fail(res, 400, 'The mobile number for ' + name + ' should be 10 digits.');
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, 400, 'The email for ' + name + ' does not look right.');
      clean.push({ name, designation, phone, email });
    }
    await pool.query('UPDATE cd_school_leads SET contacts=$2, updated_at=CURRENT_TIMESTAMP WHERE id=$1', [cur.id, JSON.stringify(clean)]);
    await addLog(cur.id, 'note', 'Extra contacts updated (' + clean.length + ').', await myName(req));
    res.json({ ok: true, contacts: clean });
  }));
  router.get('/school-leads/:id', wrap(async (req, res) => {
    const r = await load(req.params.id); if (!canSee(req, r)) return fail(res, 404, 'Not found');
    const log = (await pool.query('SELECT id,kind,text,by_name,created_at FROM cd_school_lead_log WHERE lead_id=$1 ORDER BY created_at DESC, id DESC LIMIT 200', [r.id])).rows;
    let school = null;
    if (r.school_id) {
      const sc = (await pool.query('SELECT id, code, name, headcount, is_open FROM cd_schools WHERE id=$1', [r.school_id])).rows[0];
      if (sc) { const n = Object.fromEntries((await pool.query('SELECT class_label, COUNT(*) AS n FROM cd_leads WHERE school_id=$1 GROUP BY class_label', [sc.id])).rows.map(x => [String(x.class_label || '').split('-')[0], Number(x.n)])); school = { id: sc.id, code: sc.code, name: sc.name, headcount: sc.headcount || {}, isOpen: sc.is_open, joined: n }; }
    }
    res.json({ lead: out(r, await staffNames()), log: log.map(l => ({ id: l.id, kind: l.kind, text: l.text, by: l.by_name || '', at: l.created_at })), school });
  }));
  router.patch('/school-leads/:id', wrap(async (req, res) => {
    const cur = await load(req.params.id); if (!canSee(req, cur)) return fail(res, 404, 'Not found');
    const b = req.body || {}, x = body({ ...{ school: cur.school, city: cur.city, state: cur.state, board: cur.board, contact: cur.contact_name, designation: cur.designation, phone: cur.phone, whatsapp: cur.whatsapp, email: cur.email, source: cur.source, note: cur.note, nextFollowUp: cur.next_follow_up }, ...b });
    if (x.school.length < 3) return fail(res, 400, 'Please enter the school name.');
    if (x.phone && x.phone.length !== 10) return fail(res, 400, 'The phone number should be 10 digits.');
    if (x.whatsapp && x.whatsapp.length !== 10) return fail(res, 400, 'The WhatsApp number should be 10 digits.');
    const status = b.status === undefined ? cur.status : b.status; if (!SL_KEYS.includes(status)) return fail(res, 400, 'Unknown status.');
    let owner = cur.assigned_to; if (b.assignedTo !== undefined) { if (isC(req)) return fail(res, 403, 'Only an administrator can reassign.'); owner = /^[0-9a-f-]{36}$/i.test(b.assignedTo || '') ? b.assignedTo : null; }
    await pool.query('UPDATE cd_school_leads SET school=$2,city=$3,state=$4,board=$5,contact_name=$6,designation=$7,phone=$8,whatsapp=$9,email=$10,next_follow_up=$11,source=$12,note=$13,status=$14,assigned_to=$15,updated_at=CURRENT_TIMESTAMP WHERE id=$1', [cur.id, x.school, x.city, x.state, x.board, x.contact, x.designation, x.phone, x.whatsapp, x.email, x.next || null, x.source, x.note, status, owner]);
    if (status !== cur.status) await addLog(cur.id, 'status', 'Status: ' + (SL_STATUSES.find(k => k[0] === cur.status) || [0, cur.status])[1] + ' to ' + SL_STATUSES.find(k => k[0] === status)[1], await myName(req));
    res.json({ ok: true });
  }));
  router.post('/school-leads/:id/log', wrap(async (req, res) => {
    const cur = await load(req.params.id); if (!canSee(req, cur)) return fail(res, 404, 'Not found');
    const b = req.body || {}, text = s(b.text, 2000).trim(); if (!text) return fail(res, 400, 'Please write what happened.');
    const kind = ['call', 'meeting', 'whatsapp', 'email', 'note'].includes(b.kind) ? b.kind : 'note';
    await addLog(cur.id, kind, text, await myName(req));
    const next = /^\d{4}-\d{2}-\d{2}$/.test(String(b.nextFollowUp || '')) ? String(b.nextFollowUp) : null;
    await pool.query('UPDATE cd_school_leads SET updated_at=CURRENT_TIMESTAMP' + (b.nextFollowUp !== undefined ? ', next_follow_up=$2' : '') + ' WHERE id=$1', b.nextFollowUp !== undefined ? [cur.id, next] : [cur.id]);
    res.json({ ok: true });
  }));
  router.post('/school-leads/import', adminOnly, wrap(async (req, res) => {
    const rows = Array.isArray((req.body || {}).rows) ? req.body.rows.slice(0, 1000) : []; let added = 0, skipped = 0;
    const owner = /^[0-9a-f-]{36}$/i.test((req.body || {}).assignedTo || '') ? req.body.assignedTo : null;
    for (const raw of rows) {
      const x = body(raw); if (x.school.length < 3) { skipped++; continue; }
      const dup = (await pool.query('SELECT id FROM cd_school_leads WHERE LOWER(school)=LOWER($1) AND COALESCE(phone,\'\')=$2', [x.school, x.phone])).rows[0];
      if (dup) { skipped++; continue; }
      await pool.query('INSERT INTO cd_school_leads (school,city,state,board,contact_name,designation,phone,whatsapp,email,assigned_to,source,note,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)', [x.school, x.city, x.state, x.board, x.contact, x.designation, x.phone.length === 10 ? x.phone : '', x.whatsapp.length === 10 ? x.whatsapp : (x.phone.length === 10 ? x.phone : ''), x.email, owner, x.source || 'Import', x.note, req.user.userId]); added++;
    }
    res.json({ ok: true, added, skipped });
  }));
  // Won: set the school up for the Career Discovery activity (link code, headcount) and keep the two linked
  router.post('/school-leads/:id/convert', adminOnly, wrap(async (req, res) => {
    const cur = await load(req.params.id); if (!cur) return fail(res, 404, 'Not found');
    if (cur.school_id) return res.json({ ok: true, schoolId: cur.school_id, already: true });
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let sc = null;
    for (let i = 0; i < 6 && !sc; i++) {
      const code = Array.from(crypto.randomBytes(5), b => A[b % A.length]).join('');
      try { sc = (await pool.query('INSERT INTO cd_schools (code,name,city,headcount) VALUES ($1,$2,$3,$4) RETURNING id', [code, cur.school, cur.city || '', '{}'])).rows[0]; }
      catch (e) { if (!(e && (e.code === '23505' || /unique|duplicate/i.test(String(e.message))))) throw e; }
    }
    if (!sc) return fail(res, 500, 'Could not create the school. Please try again.');
    await pool.query("UPDATE cd_school_leads SET school_id=$2, status='won', updated_at=CURRENT_TIMESTAMP WHERE id=$1", [cur.id, sc.id]);
    await addLog(cur.id, 'status', 'Won. School set up for the Career Discovery activity.', await myName(req));
    res.json({ ok: true, schoolId: sc.id });
  }));
  router.delete('/school-leads/:id', adminOnly, wrap(async (req, res) => {
    if (!(await needDeletePw(pool, req, res))) return;
    await pool.query('DELETE FROM cd_school_lead_log WHERE lead_id=$1', [Number(req.params.id)]); await pool.query('DELETE FROM cd_school_leads WHERE id=$1', [Number(req.params.id)]);
    res.json({ ok: true });
  }));

  return router;
}
