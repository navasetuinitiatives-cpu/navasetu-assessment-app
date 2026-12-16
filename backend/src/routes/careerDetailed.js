// Detailed (paid) career report layer: access codes, the long questionnaire, counsellor approval, premium dashboard data.
import { itemsFor, missing, score, bandOfClass, STREAM_KEYS, pathInfo, fromFree, freeStatus, visible } from '../utils/detailed.js';
import { properName } from '../utils/name.js';
import { requireAuth } from '../middleware/auth.js';
import { needDeletePw } from '../utils/deletePw.js';
import { warm, libFor } from '../utils/careerLibrary.js';
import { PLANS, planOf, plansForClass, journey, deliverables, SESSION_SLOTS, maxResched } from '../utils/plans.js';
import { accessState } from '../utils/access.js';
import { touchLead, restoreLead } from '../utils/retention.js';
import { upgradeQuote } from './careerAccounts.js';
import { buildExport, applyFile } from '../utils/resultReplace.js';

export function registerDetailed(router, { pool, wrap, fail, staff, hit, newCode, isCouns, s }) {
  const J = v => JSON.stringify(v);
  // Columns for a counsellor-finalised report (created on first use, so no separate migration step is needed)
  const ensureCols = (() => { let p; return () => p || (p = pool.query("ALTER TABLE cd_detailed ADD COLUMN IF NOT EXISTS result_original JSONB, ADD COLUMN IF NOT EXISTS replaced_by UUID, ADD COLUMN IF NOT EXISTS replaced_at TIMESTAMP, ADD COLUMN IF NOT EXISTS replace_note TEXT").catch(e => { p = null; throw e; })); })();
  const tenDigits = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
  const myLead = async uid => (await pool.query('SELECT * FROM cd_leads WHERE user_id=$1 ORDER BY id DESC LIMIT 1', [uid])).rows[0];
  const shape = d => d && ({ id: d.id, status: d.status, band: d.band, stream: d.stream || '', note: d.counsellor_note || '', favourite: d.favourite || (d.result && d.result.favourite) || '', submittedAt: d.submitted_at, reviewedAt: d.reviewed_at });
  const normCode = c => { const x = s(c, 20).toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^NS[A-Z0-9]{8}$/.test(x) ? 'NS-' + x.slice(2, 6) + '-' + x.slice(6) : x; };
  const lastDetailed = async leadId => (await pool.query('SELECT * FROM cd_detailed WHERE lead_id=$1', [leadId])).rows[0];
  // The counsellor shown to a student: only the one assigned to them, with their own photo and mobile. No assigned counsellor, or no photo: the dashboard shows the NavaSetu logo, never another person's photo.
  const counsellorOf = async assignedTo => {
    if (!assignedTo) return null;
    const cu = (await pool.query('SELECT full_name, display_title, profile_photo, phone_number FROM users WHERE id=$1', [assignedTo])).rows[0];
    return cu ? { name: cu.full_name, title: cu.display_title || 'Career Counsellor, NavaSetu', photo: cu.profile_photo || '', phone: tenDigits(cu.phone_number) } : null;
  };
  // Plan, journey stages and deliverables for a detailed record (null plan for records made before plans existed)
  const leadLike = r => ({ school_id: r.school_id, class_label: r.class_label, reg_class: r.reg_class, created_at: r.lead_created || r.created_at, access_closed_at: r.access_closed_at, access_until: r.access_until });
  const accessOf = (lead, d) => { const plan = d && planOf(d.plan_key); return lead ? accessState({ lead, detailed: d, plan, now: new Date() }) : null; };
  const planView = (d, lead) => {
    const plan = d && planOf(d.plan_key);
    if (!plan) return null;
    const access = lead ? accessOf(lead, d) : null;
    return { key: plan.key, name: plan.name, product: plan.product, level: plan.level, months: plan.months, school: plan.level === 'School', validUntil: access ? access.lastOpen : null, access, maxResched: maxResched(plan), journey: journey(plan, d.status, d.stages), deliverables: deliverables(plan, d.status, d.stages) };
  };
  // Who the student is: Student ID, when and in which class they registered, and (for the student's own dashboard) what an upgrade would cost
  const idBlock = r => ({ studentCode: r.student_code || '', registeredAt: r.lead_created || r.created_at || null, regClass: r.reg_class || r.class_label || '' });
  const isLockedFor = async uid => { const lead = await myLead(uid); if (!lead) return false; const d = await lastDetailed(lead.id); return !!d && accessOf(lead, d).state !== 'open'; };
  const getSetting = async k => ((await pool.query('SELECT value FROM cd_settings WHERE key=$1', [k])).rows[0] || {}).value || '';
  const eduwatch = async () => ({ title: await getSetting('eduwatch_title'), link: await getSetting('eduwatch_link'), at: await getSetting('eduwatch_at'), channel: await getSetting('eduwatch_channel') });
  const driveDirect = u => { const m = /drive\.google\.com\/file\/d\/([\w-]+)/.exec(u) || /drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/.exec(u); return m ? 'https://drive.google.com/uc?export=download&id=' + m[1] : u; };

  /* ---------------- STUDENT ---------------- */
  router.get('/detailed/me', requireAuth, wrap(async (req, res) => {
    const lead = await myLead(req.user.userId);
    if (!lead) return res.json({ status: 'none', freeDone: false });
    let d = await lastDetailed(lead.id);
    if (d && await touchLead(pool, lead)) d = await lastDetailed(lead.id); // a dormant account wakes up on login
    const fs = freeStatus(lead);
    if (!d) return res.json({ status: 'none', freeDone: fs.ok, classLabel: lead.class_label || '', stream: lead.stream || '' });
    if (fs.ok && d.band === '1112' && d.stream !== fs.stream && ['draft', 'returned'].includes(d.status)) { // the subject combination is chosen while answering Part A
      await pool.query('UPDATE cd_detailed SET stream=$2 WHERE id=$1', [d.id, fs.stream]); d = { ...d, stream: fs.stream };
    }
    const out = shape(d);
    out.freeDone = fs.ok;
    if (['draft', 'returned'].includes(d.status) && fs.ok) { out.items = itemsFor(d.band, d.stream); out.answers = d.answers || {}; }
    const acc = accessOf(lead, d), locked = acc.state !== 'open';
    if (!locked && d.status === 'approved' && d.result) { out.result = visible(d.result); out.lib = await libFor(pool, d.result, d.favourite || d.result.favourite); }
    if (locked) { delete out.items; delete out.answers; out.locked = true; }
    out.student = { name: properName(lead.student_name || ''), classLabel: lead.class_label || '', school: lead.school_name || '', ...idBlock({ ...lead, lead_created: lead.created_at }) };
    out.plan = planView(d, lead); out.counsellor = await counsellorOf(lead.assigned_to); out.eduwatch = locked ? { title: '', link: '', at: '', channel: '' } : await eduwatch();
    if (!locked && planOf(d.plan_key)) out.upgrade = await upgradeQuote(pool, lead, d);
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
    if (!c) return fail(res, 400, 'This code is not valid or has already been used. Please check it, or call NavaSetu on 8448835109.');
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
    if (!c) return fail(res, 400, 'This code is not valid or has already been used. Please check it, or contact NavaSetu on 8448835109.');
    const cls = String(lead.class_label).split('-')[0], band = bandOfClass(cls);
    if (!band) return fail(res, 400, 'Your class is not set. Please contact NavaSetu on 8448835109.');
    if (c.class_label && c.class_label !== cls) return fail(res, 400, 'This code was issued for Class ' + c.class_label + '.');
    const cp = planOf(c.plan_key);
    if (cp && cp.band !== band) return fail(res, 400, 'This code is for ' + cp.product + ' (Class ' + cp.classes[0] + ' to ' + cp.classes[cp.classes.length - 1] + '). Please contact NavaSetu on 8448835109.');
    const claim = await pool.query('UPDATE cd_codes SET uses = uses + 1, redeemed_at = CURRENT_TIMESTAMP, used_by_lead = $2 WHERE id=$1 AND uses < max_uses AND status=$3 RETURNING id', [c.id, lead.id, 'issued']);
    if (!claim.rows[0]) return fail(res, 400, 'This code has already been used.');
    await pool.query('INSERT INTO cd_detailed (lead_id,user_id,code_id,band,stream,answers,status,plan_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [lead.id, req.user.userId, c.id, band, lead.stream || '', J({}), 'draft', c.plan_key || null]);
    if (!lead.note) await pool.query('UPDATE cd_leads SET note=$2 WHERE id=$1', [lead.id, 'Access code ' + c.code + (c.note ? ' (' + c.note + ')' : '')]); // the lead is tied to the code that was used
    await pool.query("UPDATE cd_leads SET status='plan_taken' WHERE id=$1 AND status IN ('new','fresh_lead','contacted','interested','submitted','counselling_booked')", [lead.id]).catch(() => {}); // free lead converted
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
    if (!fs.ok) return fail(res, 400, 'Please complete the free Learning Curve questionnaire first.');
    const bad = missing(d.band, d.stream, B);
    if (bad) return fail(res, 400, bad);
    const dur = Number.isFinite(b.durationSec) ? Math.max(0, Math.round(b.durationSec)) : null;
    const result = score(d.band, d.stream, { ...fromFree(fs.answers), ...B }, { durationSec: dur });
    // Every paid report is released only after a counsellor has reviewed it - nothing opens automatically.
    const status = 'submitted';
    await pool.query("UPDATE cd_detailed SET answers=$2, result=$3, status=$4, submitted_at=CURRENT_TIMESTAMP, counsellor_note=NULL, reviewed_by=NULL, reviewed_at=NULL WHERE id=$1", [d.id, J(B), J(result), status]);
    await ensureCols().then(() => pool.query('UPDATE cd_detailed SET result_original=NULL, replaced_by=NULL, replaced_at=NULL, replace_note=NULL WHERE id=$1', [d.id])).catch(() => {}); // a fresh submission replaces any earlier final report
    await pool.query("UPDATE cd_leads SET status='assessment_filled' WHERE id=$1 AND status IN ('new','fresh_lead','contacted','interested','submitted','plan_taken')", [lead.id]).catch(() => {}); // prompt for the counsellor: the assessment is in and waiting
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
    const planKey = s(b.planKey, 20), plan = planKey ? planOf(planKey) : null;
    if (planKey && !plan) return fail(res, 400, 'Please choose a valid plan.');
    if (plan && cls && !plan.classes.includes(cls)) return fail(res, 400, plan.name + ' is for Class ' + plan.classes.join(', ') + '.');
    const batch = 'B' + Date.now().toString(36).toUpperCase(), made = [];
    for (let i = 0; i < count; i++) {
      for (let attempt = 0; attempt < 6; attempt++) {
        const code = 'NS-' + newCode(4) + '-' + newCode(4);
        try {
          await pool.query('INSERT INTO cd_codes (code,school_id,school_name,class_label,section,batch,note,max_uses,issued_by,plan_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [code, schoolId, schoolName || null, cls || null, sec || null, batch, note || null, maxUses, req.user.userId, plan ? plan.key : null]);
          made.push(code); break;
        } catch (e) { if (!(e && (e.code === '23505' || /unique|duplicate/i.test(String(e.message))))) throw e; }
      }
    }
    res.json({ batch, codes: made, maxUses });
  }));

  router.get('/admin/detailed/codes', staff, wrap(async (req, res) => {
    const rows = (await pool.query(`SELECT c.*, u.full_name AS issuer, l.student_name AS used_by FROM cd_codes c LEFT JOIN users u ON u.id=c.issued_by LEFT JOIN cd_leads l ON l.id=c.used_by_lead ${isCouns(req) ? 'WHERE c.issued_by=$1' : ''} ORDER BY c.id DESC LIMIT 1000`, isCouns(req) ? [req.user.userId] : [])).rows;
    res.json({ codes: rows.map(r => ({ id: r.id, code: r.code, school: r.school_name || '', classLabel: r.class_label || '', section: r.section || '', batch: r.batch, note: r.note || '', status: r.status, maxUses: r.max_uses, uses: r.uses, createdAt: r.created_at, issuer: r.issuer || '', usedBy: r.used_by || '', plan: (planOf(r.plan_key) || {}).name || '' })) });
  }));
  router.patch('/admin/detailed/codes/:id', staff, wrap(async (req, res) => {
    const st = (req.body || {}).status;
    if (!['issued', 'revoked'].includes(st)) return fail(res, 400, 'Bad status.');
    const q = isCouns(req) ? 'UPDATE cd_codes SET status=$2 WHERE id=$1 AND issued_by=$3 RETURNING id' : 'UPDATE cd_codes SET status=$2 WHERE id=$1 RETURNING id';
    const r = await pool.query(q, isCouns(req) ? [Number(req.params.id), st, req.user.userId] : [Number(req.params.id), st]);
    r.rows[0] ? res.json({ ok: true }) : fail(res, 404, 'Not found');
  }));

  const queueSql = `SELECT d.*, l.student_name, l.class_label, l.school_name, l.contact_name, l.mobile, l.assigned_to, l.school_id, l.student_code, l.reg_class, l.created_at AS lead_created, l.access_closed_at, l.access_until, l.dormant_at FROM cd_detailed d JOIN cd_leads l ON l.id=d.lead_id`;
  router.get('/admin/detailed', staff, wrap(async (req, res) => {
    const st = s(req.query.status, 12), p = [], w = [];
    if (['draft', 'submitted', 'approved', 'returned'].includes(st)) { p.push(st); w.push('d.status=$' + p.length); }
    if (isCouns(req)) { p.push(req.user.userId); w.push('l.assigned_to=$' + p.length); }
    const rows = (await pool.query(`${queueSql} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY d.submitted_at DESC NULLS LAST, d.id DESC LIMIT 500`, p)).rows;
    res.json({ items: rows.map(r => ({ id: r.id, leadId: String(r.lead_id), status: r.status, student: properName(r.student_name || ''), classLabel: r.class_label || '', school: r.school_name || '', parent: r.contact_name || '', mobile: r.mobile || '', submittedAt: r.submitted_at, reviewed: !!r.reviewed_at, flags: (r.result && r.result.flags) || [], favourite: r.favourite || (r.result && r.result.favourite) || '' })) });
  }));
  const loadOne = async (req, id) => {
    const r = (await pool.query(`${queueSql} WHERE d.id=$1`, [id])).rows[0];
    if (!r || (isCouns(req) && r.assigned_to !== req.user.userId)) return null;
    if (r.dormant_at) { await restoreLead(pool, r.lead_id); return (await pool.query(`${queueSql} WHERE d.id=$1`, [id])).rows[0]; } // staff opening a dormant student wakes them
    return r;
  };
  // One student's detailed report, in any status, for the counsellor (this is also what the dashboard preview uses)
  router.get('/admin/detailed/:id', staff, wrap(async (req, res) => {
    const r = await loadOne(req, Number(req.params.id));
    if (!r) return fail(res, 404, 'Not found');
    const lib = r.result ? await libFor(pool, r.result, r.favourite || r.result.favourite) : {};
    res.json({ ...shape(r), result: visible(r.result) || null, lib, counsellor: await counsellorOf(r.assigned_to), plan: planView(r, leadLike(r)), eduwatch: await eduwatch(), student: { name: properName(r.student_name || ''), classLabel: r.class_label || '', school: r.school_name || '', ...idBlock(r) } });
  }));

  // Plans the admin can pick when making a code (filtered by class); counsellors mark the counselling stages; EduWatch edition + WhatsApp channel
  router.get('/admin/detailed/plans/list', staff, wrap(async (req, res) => {
    const cls = s(req.query.cls, 5);
    res.json({ plans: plansForClass(cls).map(p => ({ key: p.key, name: p.name, product: p.product, classes: p.classes, price: p.price })) });
  }));
  router.post('/admin/detailed/:id/stage', staff, wrap(async (req, res) => {
    const r = await loadOne(req, Number(req.params.id)), b = req.body || {}, plan = r && planOf(r.plan_key);
    if (!r) return fail(res, 404, 'Not found');
    if (!plan) return fail(res, 400, 'This student has no plan on record.');
    const k = String(b.key || ''), st = String(b.status || '');
    if (!plan.stages.includes(k) || ['assess', 'report'].includes(k)) return fail(res, 400, 'That stage is not part of this plan.');
    if (!['pending', 'scheduled', 'done'].includes(st)) return fail(res, 400, 'Bad status.');
    const at = /^\d{4}-\d{2}-\d{2}$/.test(String(b.at || '')) ? String(b.at) : null, slot = SESSION_SLOTS.includes(String(b.slot || '')) ? String(b.slot) : null, marks = { ...(r.stages || {}) }, prev = marks[k] || {};
    if (st === 'scheduled' && (!at || !slot)) return fail(res, 400, 'Choose both the date and the time slot to confirm a session.');
    if (st === 'scheduled' && prev.status === 'scheduled' && (at !== prev.at || slot !== (prev.slot || null)) && !b.reschedule) return fail(res, 400, 'This session is confirmed and locked. Tick "Student asked to reschedule" to change the date or time.');
    let resched = prev.resched || 0;
    if (b.reschedule && prev.status === 'scheduled') { if (resched >= maxResched(plan)) return fail(res, 400, 'This session has already been changed ' + resched + (resched === 1 ? ' time' : ' times') + ', which is the limit for this plan.'); resched++; }
    if (st === 'pending') { if (resched) marks[k] = { status: 'pending', resched }; else delete marks[k]; } else marks[k] = { status: st, at, slot: slot || prev.slot || null, resched };
    await pool.query('UPDATE cd_detailed SET stages=$2 WHERE id=$1', [r.id, J(marks)]);
    // keep the master lead sheet in step: a booked or finished session moves a lead on from New / Contacted
    if (r.lead_id && ['scheduled', 'done'].includes(st)) try { await pool.query("UPDATE cd_leads SET status=$2 WHERE id=$1 AND status IN ('new','fresh_lead','contacted','interested','submitted','assessment_filled')", [r.lead_id, st === 'done' ? 'counselled' : 'counselling_booked']); } catch (e) { /* best effort */ }
    res.json({ ok: true, journey: journey(plan, r.status, marks), slots: SESSION_SLOTS });
  }));
  // The counsellor can also mark each deliverable of the plan on its own (e.g. 45-minute session done, 60-minute session scheduled)
  router.post('/admin/detailed/:id/deliverable', staff, wrap(async (req, res) => {
    const r = await loadOne(req, Number(req.params.id)), b = req.body || {}, plan = r && planOf(r.plan_key);
    if (!r) return fail(res, 404, 'Not found');
    if (!plan) return fail(res, 400, 'This student has no plan on record.');
    const i = Number(b.i), st = String(b.status || '');
    if (!Number.isInteger(i) || i < 0 || i >= plan.deliverables.length) return fail(res, 400, 'That deliverable is not part of this plan.');
    if (!['pending', 'scheduled', 'done'].includes(st)) return fail(res, 400, 'Bad status.');
    const at = /^\d{4}-\d{2}-\d{2}$/.test(String(b.at || '')) ? String(b.at) : null, marks = { ...(r.stages || {}) };
    if (st === 'scheduled' && !at) return fail(res, 400, 'Choose the date to mark this as scheduled.');
    if (st === 'pending') delete marks['x' + i]; else marks['x' + i] = { status: st, at };
    await pool.query('UPDATE cd_detailed SET stages=$2 WHERE id=$1', [r.id, J(marks)]);
    res.json({ ok: true, deliverables: deliverables(plan, r.status, marks) });
  }));
  router.get('/eduwatch/edition', wrap(async (req, res) => res.json(await eduwatch())));
  router.post('/admin/eduwatch/edition', staff, wrap(async (req, res) => {
    if (isCouns(req)) return fail(res, 403, 'Only an administrator can change this.');
    const b = req.body || {}, title = s(b.title, 120), link = s(b.link, 500).trim(), channel = s(b.channel, 300).trim();
    if (link && !/^https:\/\//i.test(link) && !link.startsWith('/api/career/eduwatch/file')) return fail(res, 400, 'That is a file path on your computer, which students cannot open. Use "Upload PDF" above, or paste a Google Drive share link starting with https://');
    if (channel && !/^https:\/\//i.test(channel)) return fail(res, 400, 'The WhatsApp channel link must start with https://');
    const put = (k, v) => pool.query('INSERT INTO cd_settings (key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value', [k, v]);
    await put('eduwatch_title', title); await put('eduwatch_link', link ? driveDirect(link) : ''); await put('eduwatch_channel', channel); await put('eduwatch_at', link ? new Date().toISOString() : '');
    res.json(await eduwatch());
  }));
  // Upload the monthly EduWatch PDF straight from the admin panel (stored in the database, served to every student)
  router.post('/admin/eduwatch/upload', staff, wrap(async (req, res) => {
    if (isCouns(req)) return fail(res, 403, 'Only an administrator can change this.');
    const b = req.body || {}, m = /^data:application\/pdf;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data || ''));
    if (!m) return fail(res, 400, 'Please choose a PDF file.');
    if (m[1].length > 13.4e6) return fail(res, 400, 'That PDF is over 10 MB. Compress it (for example at ilovepdf.com) or use a Google Drive link instead.');
    if (Buffer.from(m[1].slice(0, 12), 'base64').toString('latin1').slice(0, 4) !== '%PDF') return fail(res, 400, 'That file is not a PDF.');
    const put = (k, v) => pool.query('INSERT INTO cd_settings (key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value', [k, v]);
    await pool.query("INSERT INTO cd_files (key,name,mime,data,updated_at) VALUES ('eduwatch',$1,'application/pdf',$2,now()) ON CONFLICT (key) DO UPDATE SET name=EXCLUDED.name, data=EXCLUDED.data, updated_at=now()", [s(b.name, 120) || 'EduWatch.pdf', m[1]]);
    await put('eduwatch_link', '/api/career/eduwatch/file?v=' + Date.now()); await put('eduwatch_at', new Date().toISOString());
    if (b.title !== undefined) await put('eduwatch_title', s(b.title, 120));
    res.json(await eduwatch());
  }));
  router.get('/eduwatch/file', wrap(async (req, res) => {
    const f = (await pool.query("SELECT name, data FROM cd_files WHERE key='eduwatch'")).rows[0];
    if (!f) return fail(res, 404, 'No edition has been published yet.');
    const nm = String(f.name || 'EduWatch.pdf').replace(/[^\w. -]/g, '_');
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="' + nm + '"', 'Cache-Control': 'public, max-age=300' }).send(Buffer.from(f.data, 'base64'));
  }));

  /* ---------------- RESOURCES (PDFs uploaded by the team) + BELL NOTIFICATIONS ---------------- */
  const resRow = (r, seen) => ({ id: r.id, title: r.title, description: r.description || '', fileName: r.file_name || '', size: r.size_bytes || 0, at: r.created_at, isNew: seen ? !seen.has(r.id) : undefined });
  router.get('/resources', requireAuth, wrap(async (req, res) => {
    if (await isLockedFor(req.user.userId)) return fail(res, 403, 'Your dashboard is on hold. Please contact NavaSetu to continue.');
    const rows = (await pool.query('SELECT id,title,description,file_name,size_bytes,created_at FROM cd_resources WHERE published=true AND audience=\'all\' ORDER BY created_at DESC, id DESC LIMIT 200')).rows;
    const seen = new Set((await pool.query('SELECT resource_id FROM cd_resource_seen WHERE user_id=$1', [req.user.userId])).rows.map(x => x.resource_id));
    res.json({ resources: rows.map(r => resRow(r, seen)) });
  }));
  router.get('/resources/:id/file', requireAuth, wrap(async (req, res) => {
    if (await isLockedFor(req.user.userId)) return fail(res, 403, 'Your dashboard is on hold. Please contact NavaSetu to continue.');
    const id = Number(req.params.id), f = (await pool.query('SELECT file_name,title,data FROM cd_resources WHERE id=$1 AND published=true AND audience=\'all\'', [id])).rows[0];
    if (!f) return fail(res, 404, 'This resource is no longer available.');
    await pool.query('INSERT INTO cd_resource_seen (user_id,resource_id) VALUES ($1,$2) ON CONFLICT (user_id,resource_id) DO NOTHING', [req.user.userId, id]);
    const nm = String(f.file_name || f.title || 'Resource.pdf').replace(/[^\w. -]/g, '_');
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="' + nm + '"', 'Cache-Control': 'private, max-age=60' }).send(Buffer.from(f.data, 'base64'));
  }));
  router.post('/resources/:id/seen', requireAuth, wrap(async (req, res) => {
    await pool.query('INSERT INTO cd_resource_seen (user_id,resource_id) VALUES ($1,$2) ON CONFLICT (user_id,resource_id) DO NOTHING', [req.user.userId, Number(req.params.id)]);
    res.json({ ok: true });
  }));
  // The bell: session reminders (until the session is marked done), a new EduWatch edition, and new resources. Built on the fly; only the "read" marks are stored.
  const readKeys = async uid => { const r = (await pool.query('SELECT read_keys FROM cd_notif_state WHERE user_id=$1', [uid])).rows[0]; try { return new Set(JSON.parse((r && r.read_keys) || '[]')); } catch (e) { return new Set(); } };
  router.get('/notifications', requireAuth, wrap(async (req, res) => {
    if (await isLockedFor(req.user.userId)) return res.json({ items: [], unread: 0 });
    const read = await readKeys(req.user.userId), items = [], today = new Date().toISOString().slice(0, 10);
    const lead = await myLead(req.user.userId), d = lead && await lastDetailed(lead.id), plan = d && planView(d);
    if (plan) for (const x of plan.journey) if (x.status === 'scheduled' && x.at) {
      const days = Math.round((new Date(x.at + 'T00:00:00') - new Date(today + 'T00:00:00')) / 864e5);
      items.push({ key: 'sess:' + x.key + ':' + x.at + ':' + (x.slot || ''), type: 'session', title: (days === 0 ? 'Today: ' : days === 1 ? 'Tomorrow: ' : days < 0 ? 'Awaiting completion: ' : 'Upcoming: ') + x.label, text: 'Confirmed for ' + new Date(x.at + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + (x.slot ? ', ' + x.slot : '') + (days < 0 ? '. It stays here until your counsellor marks it done.' : '.'), at: x.at + 'T00:00:00', tab: 'book', pin: true });
    }
    const ew = await eduwatch();
    if (ew.link && ew.at) items.push({ key: 'ew:' + ew.at, type: 'eduwatch', title: 'New EduWatch edition' + (ew.title ? ': ' + ew.title : ''), text: 'The latest EduWatch is ready to download.', at: ew.at, tab: 'ew' });
    const rs = (await pool.query("SELECT id,title,created_at FROM cd_resources WHERE published=true AND audience=\'all\' AND created_at > $1 ORDER BY created_at DESC LIMIT 30", [new Date(Date.now() - 45 * 864e5).toISOString()])).rows;
    for (const r of rs) items.push({ key: 'res:' + r.id, type: 'resource', title: 'New resource: ' + r.title, text: 'Open it in the Resources tab.', at: r.created_at, tab: 'res' });
    items.forEach(i => { i.read = read.has(i.key); });
    items.sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || new Date(b.at) - new Date(a.at));
    res.json({ items: items.slice(0, 40), unread: items.filter(i => !i.read).length });
  }));
  router.post('/notifications/read', requireAuth, wrap(async (req, res) => {
    const b = req.body || {}, cur = await readKeys(req.user.userId), add = Array.isArray(b.keys) ? b.keys.map(k => s(k, 120)).filter(Boolean).slice(0, 100) : [];
    add.forEach(k => cur.add(k));
    const out = J([...cur].slice(-300));
    await pool.query('INSERT INTO cd_notif_state (user_id, read_at, read_keys) VALUES ($1, now(), $2) ON CONFLICT (user_id) DO UPDATE SET read_at=now(), read_keys=EXCLUDED.read_keys', [req.user.userId, out]);
    res.json({ ok: true });
  }));
  router.get('/admin/resources', staff, wrap(async (req, res) => {
    const rows = (await pool.query('SELECT id,title,description,file_name,size_bytes,published,created_at,audience,mime FROM cd_resources ORDER BY created_at DESC, id DESC LIMIT 300')).rows;
    res.json({ resources: rows.map(r => ({ ...resRow(r), published: r.published, audience: r.audience || 'all', mime: r.mime || 'application/pdf' })) });
  }));
  // Staff (including counsellors) open any resource, including the team-only ones
  router.get('/admin/resources/:id/file', staff, wrap(async (req, res) => {
    const f = (await pool.query('SELECT file_name,title,data,mime FROM cd_resources WHERE id=$1', [Number(req.params.id)])).rows[0];
    if (!f) return fail(res, 404, 'Not found.');
    const nm = String(f.file_name || f.title || 'Resource').replace(/[^\w. -]/g, '_');
    res.set({ 'Content-Type': f.mime || 'application/pdf', 'Content-Disposition': 'inline; filename="' + nm + '"', 'Cache-Control': 'private, max-age=60' }).send(Buffer.from(f.data, 'base64'));
  }));
  router.post('/admin/resources', staff, wrap(async (req, res) => {
    if (isCouns(req)) return fail(res, 403, 'Only an administrator can add resources.');
    const b = req.body || {}, audience = b.audience === 'team' ? 'team' : 'all', m = /^data:(application\/pdf|image\/png|image\/jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data || '')), title = s(b.title, 140).trim();
    if (title.length < 3) return fail(res, 400, 'Please give the resource a title (at least 3 characters).');
    if (!m) return fail(res, 400, audience === 'team' ? 'Please choose a PDF, PNG or JPG file.' : 'Please choose a PDF file.');
    if (audience === 'all' && m[1] !== 'application/pdf') return fail(res, 400, 'Resources for students must be PDF files. Images can be added as team-only resources.');
    const mime = m[1]; m.splice(1, 1);
    if (m[1].length > 13.4e6) return fail(res, 400, 'That PDF is over 10 MB. Compress it first (for example at ilovepdf.com).');
    const head = Buffer.from(m[1].slice(0, 16), 'base64'), okMagic = mime === 'application/pdf' ? head.toString('latin1').slice(0, 4) === '%PDF' : mime === 'image/png' ? head[0] === 0x89 && head[1] === 0x50 : head[0] === 0xFF && head[1] === 0xD8;
    if (!okMagic) return fail(res, 400, 'That file does not look like a ' + (mime === 'application/pdf' ? 'PDF' : 'valid image') + '.');
    const r = (await pool.query('INSERT INTO cd_resources (title,description,file_name,size_bytes,data,created_by,audience,mime) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [title, s(b.description, 300).trim() || null, s(b.name, 120) || 'Resource', Math.floor(m[1].length * 0.75), m[1], req.user.userId, audience, mime])).rows[0];
    res.json({ ok: true, id: r.id });
  }));
  router.delete('/admin/resources/:id', staff, wrap(async (req, res) => {
    if (isCouns(req)) return fail(res, 403, 'Only an administrator can delete resources.');
    if (!(await needDeletePw(pool, req, res))) return;
    const id = Number(req.params.id);
    await pool.query('DELETE FROM cd_resources WHERE id=$1', [id]); await pool.query('DELETE FROM cd_resource_seen WHERE resource_id=$1', [id]);
    res.json({ ok: true });
  }));
  router.get('/admin/leads/:leadId/detailed', staff, wrap(async (req, res) => {
    const r = (await pool.query(`${queueSql} WHERE d.lead_id=$1`, [Number(req.params.leadId)])).rows[0];
    if (!r || (isCouns(req) && r.assigned_to !== req.user.userId)) return fail(res, 404, 'No detailed report for this student.');
    res.json({ id: r.id, status: r.status });
  }));
  // Final report from the Assessment Desk: download the scores as a data file, edit, upload. The original computed result is kept.
  router.get('/admin/detailed/:id/export', staff, wrap(async (req, res) => {
    const r = await loadOne(req, Number(req.params.id));
    if (!r || !r.result) return fail(res, 404, 'There is no report to export yet.');
    await ensureCols();
    const row = (await pool.query('SELECT replaced_at FROM cd_detailed WHERE id=$1', [r.id])).rows[0] || {};
    res.setHeader('Content-Disposition', `attachment; filename="NavaSetu-report-data-${r.student_code || r.id}.json"`);
    res.json(buildExport({ id: r.id, band: r.band, stream: r.stream, result: r.result, replaced: !!row.replaced_at }));
  }));
  router.post('/admin/detailed/:id/replace', staff, wrap(async (req, res) => {
    const r = await loadOne(req, Number(req.params.id)), b = req.body || {};
    if (!r || !r.result) return fail(res, 404, 'There is no report to replace yet.');
    if (!['submitted', 'approved'].includes(r.status)) return fail(res, 400, 'Only a submitted or approved report can be replaced.');
    const why = s(b.note, 500).trim(); if (!why) return fail(res, 400, 'Please say in a line why the report was changed (for example "after the Assessment Desk review").');
    if (JSON.stringify(b.file || '').length > 600000) return fail(res, 400, 'That file is too large.');
    let out; try { await ensureCols(); out = applyFile(r.result, b.file, r); } catch (e) { return fail(res, 400, e.message); }
    if (b.checkOnly) return res.json({ ok: true, checked: true, warnings: out.warnings });
    await pool.query('UPDATE cd_detailed SET result_original=COALESCE(result_original, result), result=$2, replaced_by=$3, replaced_at=CURRENT_TIMESTAMP, replace_note=$4 WHERE id=$1', [r.id, J(out.result), req.user.userId, why]);
    try { await pool.query("INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id) VALUES ($1,'detailed_report_replaced','cd_detailed',$2)", [req.user.userId, String(r.id)]); } catch (e) { /* audit is best effort */ }
    res.json({ ok: true, warnings: out.warnings });
  }));
  router.post('/admin/detailed/:id/restore-original', staff, wrap(async (req, res) => {
    const r = await loadOne(req, Number(req.params.id));
    if (!r) return fail(res, 404, 'Not found');
    await ensureCols();
    const o = (await pool.query('SELECT result_original FROM cd_detailed WHERE id=$1', [r.id])).rows[0];
    if (!o || !o.result_original) return fail(res, 400, 'This report has not been replaced.');
    await pool.query('UPDATE cd_detailed SET result=result_original, result_original=NULL, replaced_by=NULL, replaced_at=NULL, replace_note=NULL WHERE id=$1', [r.id]);
    try { await pool.query("INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id) VALUES ($1,'detailed_report_restored','cd_detailed',$2)", [req.user.userId, String(r.id)]); } catch (e) { /* audit is best effort */ }
    res.json({ ok: true });
  }));
  router.get('/admin/detailed/:id/replace-info', staff, wrap(async (req, res) => {
    const r = await loadOne(req, Number(req.params.id));
    if (!r) return fail(res, 404, 'Not found');
    await ensureCols();
    const x = (await pool.query('SELECT d.replaced_at, d.replace_note, u.full_name FROM cd_detailed d LEFT JOIN users u ON u.id=d.replaced_by WHERE d.id=$1', [r.id])).rows[0] || {};
    res.json({ replaced: !!x.replaced_at, at: x.replaced_at || null, by: x.full_name || '', note: x.replace_note || '' });
  }));
  router.post('/admin/detailed/:id/review', staff, wrap(async (req, res) => {
    const r = await loadOne(req, Number(req.params.id)), b = req.body || {};
    if (!r) return fail(res, 404, 'Not found');
    if (r.status !== 'submitted' && r.status !== 'approved') return fail(res, 400, 'This report is not waiting for review.');
    if (b.action === 'approve') {
      const fav = b.favourite && pathInfo(String(b.favourite)) ? String(b.favourite) : null;
      await pool.query("UPDATE cd_detailed SET status='approved', favourite=$2, counsellor_note=$3, reviewed_by=$4, reviewed_at=CURRENT_TIMESTAMP WHERE id=$1", [r.id, fav, s(b.note, 1000) || null, req.user.userId]);
      if (r.lead_id) await pool.query("UPDATE cd_leads SET status='plan_taken' WHERE id=$1 AND status='assessment_filled'", [r.lead_id]).catch(() => {}); // review done, the prompt clears
    } else if (b.action === 'return') {
      if (!s(b.note, 1000).trim()) return fail(res, 400, 'Please add a note telling the student what to redo.');
      await pool.query("UPDATE cd_detailed SET status='returned', counsellor_note=$2, reviewed_by=$3, reviewed_at=CURRENT_TIMESTAMP WHERE id=$1", [r.id, s(b.note, 1000), req.user.userId]);
    } else return fail(res, 400, 'Choose approve or return.');
    res.json({ ok: true });
  }));
}
