// Detailed (paid) career report layer: access codes, the long questionnaire, counsellor approval, premium dashboard data.
import { itemsFor, missing, score, bandOfClass, STREAM_KEYS, pathInfo, fromFree, freeStatus } from '../utils/detailed.js';
import { requireAuth } from '../middleware/auth.js';
import { warm, libFor } from '../utils/careerLibrary.js';

export function registerDetailed(router, { pool, wrap, fail, staff, hit, newCode, isCouns, s }) {
  const J = v => JSON.stringify(v);
  const myLead = async uid => (await pool.query('SELECT * FROM cd_leads WHERE user_id=$1 ORDER BY id DESC LIMIT 1', [uid])).rows[0];
  const shape = d => d && ({ id: d.id, status: d.status, band: d.band, stream: d.stream || '', note: d.counsellor_note || '', favourite: d.favourite || (d.result && d.result.favourite) || '', submittedAt: d.submitted_at, reviewedAt: d.reviewed_at });
  const normCode = c => { const x = s(c, 20).toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^NS[A-Z0-9]{8}$/.test(x) ? 'NS-' + x.slice(2, 6) + '-' + x.slice(6) : x; };
  const lastDetailed = async leadId => (await pool.query('SELECT * FROM cd_detailed WHERE lead_id=$1', [leadId])).rows[0];

  /* ---------------- STUDENT ---------------- */
  router.get('/detailed/me', requireAuth, wrap(async (req, res) => {
    const lead = await myLead(req.user.userId);
    if (!lead) return res.json({ status: 'none', freeDone: false });
    let d = await lastDetailed(lead.id);
    const fs = freeStatus(lead);
    if (!d) return res.json({ status: 'none', freeDone: fs.ok, classLabel: lead.class_label || '', stream: lead.stream || '' });
    if (fs.ok && d.band === '1112' && d.stream !== fs.stream && ['draft', 'returned'].includes(d.status)) { // the subject combination is chosen while answering Part A
      await pool.query('UPDATE cd_detailed SET stream=$2 WHERE id=$1', [d.id, fs.stream]); d = { ...d, stream: fs.stream };
    }
    const out = shape(d);
    out.freeDone = fs.ok;
    if (['draft', 'returned'].includes(d.status) && fs.ok) { out.items = itemsFor(d.band, d.stream); out.answers = d.answers || {}; }
    if (d.status === 'approved') { out.result = d.result; out.lib = await libFor(pool, d.result, d.favourite || d.result.favourite); }
    out.student = { name: lead.student_name || '', classLabel: lead.class_label || '', school: lead.school_name || '' };
    res.json(out);
  }));

  // Is this access code usable? Public (a child can enter it while registering) but rate-limited; it does not use the code up.
  const usable = async raw => {
    const code = normCode(raw), c = (await pool.query('SELECT * FROM cd_codes WHERE code=$1', [code])).rows[0];
    return c && c.status === 'issued' && c.uses < c.max_uses ? c : null;
  };
  router.post('/code/check', wrap(async (req, res) => {
    if (hit('cck:' + req.ip, 120, 3600e3)) return fail(res, 429, 'Too many attempts. Please try again later.');
    const c = await usable((req.body || {}).code);
    if (!c) return fail(res, 400, 'This code is not valid or has already been used. Please check it, or call NavaSetu on 8556840001.');
    res.json({ ok: true, classLabel: c.class_label || '' });
  }));

  // Use a code. The free questionnaire (Part A) must already be on file; the code then opens Part B.
  router.post('/detailed/redeem', requireAuth, wrap(async (req, res) => {
    if (hit('red:' + req.user.userId, 12, 3600e3) || hit('redip:' + req.ip, 200, 3600e3)) return fail(res, 429, 'Too many attempts. Please try again later.');
    const lead = await myLead(req.user.userId);
    if (!lead) return fail(res, 400, 'Please complete your registration first.');
    const existing = await lastDetailed(lead.id);
    if (existing) return res.json({ status: existing.status });
    const c = await usable((req.body || {}).code);
    if (!c) return fail(res, 400, 'This code is not valid or has already been used. Please check it, or contact NavaSetu on 8556840001.');
    const cls = String(lead.class_label).split('-')[0], band = bandOfClass(cls);
    if (!band) return fail(res, 400, 'Your class is not set. Please contact NavaSetu on 8556840001.');
    if (c.class_label && c.class_label !== cls) return fail(res, 400, 'This code was issued for Class ' + c.class_label + '.');
    const claim = await pool.query('UPDATE cd_codes SET uses = uses + 1, redeemed_at = CURRENT_TIMESTAMP, used_by_lead = $2 WHERE id=$1 AND uses < max_uses AND status=$3 RETURNING id', [c.id, lead.id, 'issued']);
    if (!claim.rows[0]) return fail(res, 400, 'This code has already been used.');
    await pool.query('INSERT INTO cd_detailed (lead_id,user_id,code_id,band,stream,answers,status) VALUES ($1,$2,$3,$4,$5,$6,$7)', [lead.id, req.user.userId, c.id, band, lead.stream || '', J({}), 'draft']);
    if (!lead.note) await pool.query('UPDATE cd_leads SET note=$2 WHERE id=$1', [lead.id, 'Access code ' + c.code + (c.note ? ' (' + c.note + ')' : '')]); // the lead is tied to the code that was used
    res.json({ status: 'draft' });
  }));

  router.put('/detailed/draft', requireAuth, wrap(async (req, res) => {
    const lead = await myLead(req.user.userId), d = lead && await lastDetailed(lead.id);
    if (!d || !['draft', 'returned'].includes(d.status)) return fail(res, 400, 'Nothing to save.');
    const a = (req.body || {}).answers;
    if (!a || typeof a !== 'object' || JSON.stringify(a).length > 40000) return fail(res, 400, 'Bad request.');
    await pool.query('UPDATE cd_detailed SET answers=$2 WHERE id=$1', [d.id, J(a)]);
    res.json({ ok: true });
  }));

  router.post('/detailed/submit', requireAuth, wrap(async (req, res) => {
    const lead = await myLead(req.user.userId), d = lead && await lastDetailed(lead.id);
    if (!d || !['draft', 'returned'].includes(d.status)) return fail(res, 400, 'There is nothing to submit.');
    const b = req.body || {}, B = b.answers, fs = freeStatus(lead);
    if (!fs.ok) return fail(res, 400, 'Please complete the free Career Discovery questionnaire first.');
    const bad = missing(d.band, d.stream, B);
    if (bad) return fail(res, 400, bad);
    const dur = Number.isFinite(b.durationSec) ? Math.max(0, Math.round(b.durationSec)) : null;
    const result = score(d.band, d.stream, { ...fromFree(fs.answers), ...B }, { durationSec: dur });
    // Individuals with a clean result open the dashboard at once; school-link students are always approved by a counsellor. Anything the checks flag (rushed, same answer throughout, free/detailed answers clashing...) waits for a counsellor.
    const status = result.flags.length || lead.source === 'school' ? 'submitted' : 'approved'; // school-link students are always approved by hand
    await pool.query("UPDATE cd_detailed SET answers=$2, result=$3, status=$4, submitted_at=CURRENT_TIMESTAMP, counsellor_note=NULL, reviewed_by=NULL, reviewed_at=NULL WHERE id=$1", [d.id, J(B), J(result), status]);
    res.json({ status });
    warm(pool, result.paths.filter(p => p.scenario !== 'Not open').slice(0, 6).map(p => p.id)).catch(() => {}); // background: fetch library facts for the top paths
  }));

  /* ---------------- STAFF ---------------- */
  // Create access codes: unique single-use codes for a batch, or one shared code with a maximum number of uses (e.g. one school section).
  router.post('/admin/detailed/codes', staff, wrap(async (req, res) => {
    const b = req.body || {}, mode = b.mode === 'shared' ? 'shared' : 'unique';
    const count = mode === 'unique' ? Math.min(Math.max(parseInt(b.count, 10) || 1, 1), 500) : 1;
    const maxUses = mode === 'shared' ? Math.min(Math.max(parseInt(b.maxUses, 10) || 1, 1), 1000) : 1;
    const cls = s(b.classLabel, 5), sec = s(b.section, 5).toUpperCase(), note = s(b.note, 200);
    let schoolId = null, schoolName = s(b.schoolName, 120);
    if (b.schoolId) { const sc = (await pool.query('SELECT id,name FROM cd_schools WHERE id=$1', [Number(b.schoolId)])).rows[0]; if (sc) { schoolId = sc.id; schoolName = sc.name; } }
    if (cls && !['VIII', 'IX', 'X', 'XI', 'XII'].includes(cls)) return fail(res, 400, 'Class must be VIII to XII.');
    const batch = 'B' + Date.now().toString(36).toUpperCase(), made = [];
    for (let i = 0; i < count; i++) {
      for (let attempt = 0; attempt < 6; attempt++) {
        const code = 'NS-' + newCode(4) + '-' + newCode(4);
        try {
          await pool.query('INSERT INTO cd_codes (code,school_id,school_name,class_label,section,batch,note,max_uses,issued_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [code, schoolId, schoolName || null, cls || null, sec || null, batch, note || null, maxUses, req.user.userId]);
          made.push(code); break;
        } catch (e) { if (!(e && (e.code === '23505' || /unique|duplicate/i.test(String(e.message))))) throw e; }
      }
    }
    res.json({ batch, codes: made, maxUses });
  }));

  router.get('/admin/detailed/codes', staff, wrap(async (req, res) => {
    const rows = (await pool.query(`SELECT c.*, u.full_name AS issuer, l.student_name AS used_by FROM cd_codes c LEFT JOIN users u ON u.id=c.issued_by LEFT JOIN cd_leads l ON l.id=c.used_by_lead ${isCouns(req) ? 'WHERE c.issued_by=$1' : ''} ORDER BY c.id DESC LIMIT 1000`, isCouns(req) ? [req.user.userId] : [])).rows;
    res.json({ codes: rows.map(r => ({ id: r.id, code: r.code, school: r.school_name || '', classLabel: r.class_label || '', section: r.section || '', batch: r.batch, note: r.note || '', status: r.status, maxUses: r.max_uses, uses: r.uses, createdAt: r.created_at, issuer: r.issuer || '', usedBy: r.used_by || '' })) });
  }));
  router.patch('/admin/detailed/codes/:id', staff, wrap(async (req, res) => {
    const st = (req.body || {}).status;
    if (!['issued', 'revoked'].includes(st)) return fail(res, 400, 'Bad status.');
    const q = isCouns(req) ? 'UPDATE cd_codes SET status=$2 WHERE id=$1 AND issued_by=$3 RETURNING id' : 'UPDATE cd_codes SET status=$2 WHERE id=$1 RETURNING id';
    const r = await pool.query(q, isCouns(req) ? [Number(req.params.id), st, req.user.userId] : [Number(req.params.id), st]);
    r.rows[0] ? res.json({ ok: true }) : fail(res, 404, 'Not found');
  }));

  const queueSql = `SELECT d.*, l.student_name, l.class_label, l.school_name, l.contact_name, l.mobile, l.assigned_to FROM cd_detailed d JOIN cd_leads l ON l.id=d.lead_id`;
  router.get('/admin/detailed', staff, wrap(async (req, res) => {
    const st = s(req.query.status, 12), p = [], w = [];
    if (['draft', 'submitted', 'approved', 'returned'].includes(st)) { p.push(st); w.push('d.status=$' + p.length); }
    if (isCouns(req)) { p.push(req.user.userId); w.push('l.assigned_to=$' + p.length); }
    const rows = (await pool.query(`${queueSql} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY d.submitted_at DESC NULLS LAST, d.id DESC LIMIT 500`, p)).rows;
    res.json({ items: rows.map(r => ({ id: r.id, leadId: String(r.lead_id), status: r.status, student: r.student_name || '', classLabel: r.class_label || '', school: r.school_name || '', parent: r.contact_name || '', mobile: r.mobile || '', submittedAt: r.submitted_at, reviewed: !!r.reviewed_at, flags: (r.result && r.result.flags) || [], favourite: r.favourite || (r.result && r.result.favourite) || '' })) });
  }));
  const loadOne = async (req, id) => {
    const r = (await pool.query(`${queueSql} WHERE d.id=$1`, [id])).rows[0];
    if (!r || (isCouns(req) && r.assigned_to !== req.user.userId)) return null;
    return r;
  };
  // One student's detailed report, in any status, for the counsellor (this is also what the dashboard preview uses)
  router.get('/admin/detailed/:id', staff, wrap(async (req, res) => {
    const r = await loadOne(req, Number(req.params.id));
    if (!r) return fail(res, 404, 'Not found');
    const lib = r.result ? await libFor(pool, r.result, r.favourite || r.result.favourite) : {};
    const cu = r.assigned_to ? (await pool.query('SELECT full_name, display_title, profile_photo FROM users WHERE id=$1', [r.assigned_to])).rows[0] : null;
    res.json({ ...shape(r), result: r.result || null, lib, counsellor: cu ? { name: cu.full_name, title: cu.display_title || 'Career Counsellor, NavaSetu', photo: cu.profile_photo || '' } : null, student: { name: r.student_name || '', classLabel: r.class_label || '', school: r.school_name || '' } });
  }));
  router.get('/admin/leads/:leadId/detailed', staff, wrap(async (req, res) => {
    const r = (await pool.query(`${queueSql} WHERE d.lead_id=$1`, [Number(req.params.leadId)])).rows[0];
    if (!r || (isCouns(req) && r.assigned_to !== req.user.userId)) return fail(res, 404, 'No detailed report for this student.');
    res.json({ id: r.id, status: r.status });
  }));
  router.post('/admin/detailed/:id/review', staff, wrap(async (req, res) => {
    const r = await loadOne(req, Number(req.params.id)), b = req.body || {};
    if (!r) return fail(res, 404, 'Not found');
    if (r.status !== 'submitted' && r.status !== 'approved') return fail(res, 400, 'This report is not waiting for review.');
    if (b.action === 'approve') {
      const fav = b.favourite && pathInfo(String(b.favourite)) ? String(b.favourite) : null;
      await pool.query("UPDATE cd_detailed SET status='approved', favourite=$2, counsellor_note=$3, reviewed_by=$4, reviewed_at=CURRENT_TIMESTAMP WHERE id=$1", [r.id, fav, s(b.note, 1000) || null, req.user.userId]);
    } else if (b.action === 'return') {
      if (!s(b.note, 1000).trim()) return fail(res, 400, 'Please add a note telling the student what to redo.');
      await pool.query("UPDATE cd_detailed SET status='returned', counsellor_note=$2, reviewed_by=$3, reviewed_at=CURRENT_TIMESTAMP WHERE id=$1", [r.id, s(b.note, 1000), req.user.userId]);
    } else return fail(res, 400, 'Choose approve or return.');
    res.json({ ok: true });
  }));
}
