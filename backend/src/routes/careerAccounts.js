// Payments (transactions), plan upgrades, the editable price list, access controls and the retention panel.
// Billing itself is done in NS-ERP: here the JV number, the invoice number and a copy of the invoice are only recorded.
import { PLANS, planOf, upgradeTargets, isSchoolPlan, applyPriceOverrides, priceDefaults, LEVEL_RANK } from '../utils/plans.js';
import { accessState } from '../utils/access.js';
import { runRetention, restoreLead, dormantMonths, DORMANT_DEFAULT_MONTHS } from '../utils/retention.js';
import { needDeletePw } from '../utils/deletePw.js';

// School-link students who joined before plans existed get the School plan for their class.
export async function backfillSchoolPlans(pool) {
  const rows = (await pool.query('SELECT d.id, d.band, d.created_at FROM cd_detailed d JOIN cd_leads l ON l.id=d.lead_id WHERE l.school_id IS NOT NULL AND d.plan_key IS NULL AND d.code_id IS NULL')).rows;
  for (const r of rows) await pool.query('UPDATE cd_detailed SET plan_key=$2, plan_activated_at=COALESCE(plan_activated_at,$3) WHERE id=$1', [r.id, r.band === '810' ? 'FB-SCHOOL' : 'CC-SCHOOL', r.created_at]);
  return rows.length;
}
export async function loadPrices(pool) { try { applyPriceOverrides((await pool.query('SELECT plan_key, price FROM cd_plan_prices')).rows); } catch (e) { /* table not there yet */ } }

// What a student pays to move up: the new plan's price, less what has already been paid (the school's per-student fee, and any payments recorded).
export async function upgradeQuote(pool, lead, detailed) {
  const plan = detailed && planOf(detailed.plan_key); if (!plan) return null;
  let fee = 0;
  if (lead.school_id) { const sc = (await pool.query('SELECT fee_per_student FROM cd_schools WHERE id=$1', [lead.school_id])).rows[0]; fee = sc && sc.fee_per_student ? Number(sc.fee_per_student) : 0; }
  const paid = Number(((await pool.query('SELECT COALESCE(SUM(amount),0) AS t FROM cd_transactions WHERE lead_id=$1', [lead.id])).rows[0] || {}).t || 0);
  const credit = isSchoolPlan(plan) ? fee : (paid > 0 ? fee + paid : plan.price);
  return { from: plan.key, creditLabel: isSchoolPlan(plan) ? 'already paid through your school' : 'already paid', schoolFee: fee, options: upgradeTargets(plan).map(p => ({ key: p.key, name: p.name, level: p.level, product: p.product, price: p.price, credit, amount: Math.max(0, p.price - credit) })) };
}

export function registerAccounts(router, { pool, wrap, fail, staff, adminOnly, isCouns, s, hit }) {
  const J = v => JSON.stringify(v);
  const myName = async req => ((await pool.query('SELECT full_name FROM users WHERE id=$1', [req.user.userId])).rows[0] || {}).full_name || '';
  const date = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
  const leadFor = async (req, res, id) => {
    const l = (await pool.query('SELECT * FROM cd_leads WHERE id=$1', [Number(id)])).rows[0];
    if (!l) { fail(res, 404, 'Student not found.'); return null; }
    if (isCouns(req) && l.assigned_to !== req.user.userId) { fail(res, 403, 'This student is not assigned to you.'); return null; }
    return l;
  };
  // A copy of the invoice (PDF, PNG or JPG, up to 2 MB) kept with the payment
  const readFile = f => {
    if (!f || !f.data) return { ok: true, none: true };
    const m = /^data:(application\/pdf|image\/png|image\/jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(f.data));
    if (!m) return { err: 'Please attach the invoice as a PDF, PNG or JPG.' };
    if (m[2].length > 2.8e6) return { err: 'That file is over 2 MB. Please compress it.' };
    const head = Buffer.from(m[2].slice(0, 16), 'base64');
    const good = m[1] === 'application/pdf' ? head.toString('latin1').slice(0, 4) === '%PDF' : m[1] === 'image/png' ? head[0] === 0x89 && head[1] === 0x50 : head[0] === 0xff && head[1] === 0xd8;
    if (!good) return { err: 'That file does not look like a ' + m[1].split('/')[1].toUpperCase() + '.' };
    return { ok: true, name: s(f.name, 120).replace(/[^\w. -]/g, '_') || 'invoice', mime: m[1], data: m[2] };
  };
  const insertTxn = async (req, t) => (await pool.query(
    'INSERT INTO cd_transactions (txn_date,kind,lead_id,school_id,plan_key,amount,mode,reference,jv_no,invoice_no,note,file_name,file_mime,file_data,recorded_by,recorded_by_name,upgrade_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id',
    [t.date, t.kind, t.leadId || null, t.schoolId || null, t.planKey || null, t.amount, t.mode, t.reference, t.jvNo, t.invoiceNo, t.note, t.file.name || null, t.file.mime || null, t.file.data || null, req.user.userId, await myName(req), t.upgradeId || null])).rows[0].id;
  const parseTxn = b => {
    const amount = Math.round(Number(b.amount)), d = date(b.date);
    if (!Number.isFinite(amount) || amount < 0 || amount > 10000000) return { err: 'Enter the amount received in rupees.' };
    if (!d) return { err: 'Choose the date the payment was received.' };
    const file = readFile(b.file); if (file.err) return { err: file.err };
    return { date: d, amount, mode: s(b.mode, 30).trim(), reference: s(b.reference, 80).trim(), jvNo: s(b.jvNo, 40).trim(), invoiceNo: s(b.invoiceNo, 40).trim(), note: s(b.note, 300).trim(), file: file.none ? {} : file };
  };
  const txnOut = r => ({ id: r.id, date: r.txn_date, kind: r.kind, leadId: r.lead_id ? String(r.lead_id) : null, schoolId: r.school_id, planKey: r.plan_key, plan: r.plan_key && PLANS[r.plan_key] ? PLANS[r.plan_key].name : '', amount: Number(r.amount), mode: r.mode || '', reference: r.reference || '', jvNo: r.jv_no || '', invoiceNo: r.invoice_no || '', note: r.note || '', hasFile: !!r.file_name, fileName: r.file_name || '', by: r.recorded_by_name || '', at: r.created_at, student: r.student_name || '', studentCode: r.student_code || '', school: r.school_label || '' });
  const TXN_SELECT = 'SELECT t.id,t.txn_date,t.kind,t.lead_id,t.school_id,t.plan_key,t.amount,t.mode,t.reference,t.jv_no,t.invoice_no,t.note,t.file_name,t.recorded_by_name,t.created_at, l.student_name, l.student_code, COALESCE(sc.name, l.school_name) AS school_label FROM cd_transactions t LEFT JOIN cd_leads l ON l.id=t.lead_id LEFT JOIN cd_schools sc ON sc.id=COALESCE(t.school_id, l.school_id)';

  /* ---------- payments ---------- */
  router.get('/admin/transactions', adminOnly, wrap(async (req, res) => {
    const p = [], w = [], q = req.query;
    if (isCouns(req)) { p.push(req.user.userId); w.push('l.assigned_to=$' + p.length); }
    if (q.leadId) { p.push(Number(q.leadId)); w.push('t.lead_id=$' + p.length); }
    if (q.schoolId) { p.push(Number(q.schoolId)); w.push('COALESCE(t.school_id, l.school_id)=$' + p.length); }
    if (['plan', 'upgrade', 'school', 'other'].includes(q.kind)) { p.push(q.kind); w.push('t.kind=$' + p.length); }
    if (date(q.from)) { p.push(q.from); w.push('t.txn_date>=$' + p.length); }
    if (date(q.to)) { p.push(q.to); w.push('t.txn_date<=$' + p.length); }
    const rows = (await pool.query(`${TXN_SELECT} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY t.txn_date DESC, t.id DESC LIMIT 1000`, p)).rows;
    let list = rows.map(txnOut); const t = s(q.q, 60).toLowerCase().trim();
    if (t) list = list.filter(x => [x.student, x.studentCode, x.school, x.reference, x.jvNo, x.invoiceNo, x.note].join(' ').toLowerCase().includes(t));
    res.json({ transactions: list, total: list.reduce((a, x) => a + x.amount, 0) });
  }));
  const csvCell = v => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  router.get('/admin/transactions.csv', adminOnly, wrap(async (req, res) => {
    const rows = (await pool.query(`${TXN_SELECT} ORDER BY t.txn_date, t.id LIMIT 20000`)).rows.map(txnOut);
    const head = ['Date', 'Type', 'Student ID', 'Student', 'School', 'Plan', 'Amount (Rs, incl. GST)', 'Mode', 'Reference', 'JV no.', 'Invoice no.', 'Note', 'Recorded by'];
    const body = rows.map(r => [r.date, r.kind, r.studentCode, r.student, r.school, r.plan, r.amount, r.mode, r.reference, r.jvNo, r.invoiceNo, r.note, r.by]);
    res.type('text/csv').attachment('transactions.csv').send('﻿' + [head, ...body].map(r => r.map(csvCell).join(',')).join('\r\n'));
  }));
  router.post('/admin/transactions', adminOnly, wrap(async (req, res) => {
    const b = req.body || {}, t = parseTxn(b); if (t.err) return fail(res, 400, t.err);
    if (b.schoolId && !b.leadId) {
      if (isCouns(req)) return fail(res, 403, 'Only an administrator records school payments.');
      const sc = (await pool.query('SELECT id FROM cd_schools WHERE id=$1', [Number(b.schoolId)])).rows[0]; if (!sc) return fail(res, 404, 'School not found.');
      return res.json({ id: await insertTxn(req, { ...t, kind: 'school', schoolId: sc.id }) });
    }
    const lead = await leadFor(req, res, b.leadId); if (!lead) return;
    const d = (await pool.query('SELECT plan_key FROM cd_detailed WHERE lead_id=$1', [lead.id])).rows[0];
    const id = await insertTxn(req, { ...t, kind: b.kind === 'other' ? 'other' : 'plan', leadId: lead.id, planKey: d && d.plan_key });
    res.json({ id });
  }));
  router.get('/admin/transactions/:id/file', adminOnly, wrap(async (req, res) => {
    const f = (await pool.query('SELECT t.file_name,t.file_mime,t.file_data,t.lead_id FROM cd_transactions t WHERE t.id=$1', [Number(req.params.id)])).rows[0];
    if (!f || !f.file_data) return fail(res, 404, 'No file attached.');
    if (isCouns(req)) { const l = f.lead_id && (await pool.query('SELECT assigned_to FROM cd_leads WHERE id=$1', [f.lead_id])).rows[0]; if (!l || l.assigned_to !== req.user.userId) return fail(res, 403, 'Not allowed.'); }
    res.set({ 'Content-Type': f.file_mime, 'Content-Disposition': 'inline; filename="' + String(f.file_name || 'invoice').replace(/[^\w. -]/g, '_') + '"', 'Cache-Control': 'private, max-age=60' }).send(Buffer.from(f.file_data, 'base64'));
  }));
  router.patch('/admin/transactions/:id', adminOnly, wrap(async (req, res) => {
    const id = Number(req.params.id), b = req.body || {}, cur = (await pool.query('SELECT * FROM cd_transactions WHERE id=$1', [id])).rows[0];
    if (!cur) return fail(res, 404, 'Not found.');
    const f = readFile(b.file); if (f.err) return fail(res, 400, f.err);
    const d = b.date === undefined ? cur.txn_date : date(b.date); if (!d) return fail(res, 400, 'Choose a valid date.');
    const amt = b.amount === undefined ? Number(cur.amount) : Math.round(Number(b.amount)); if (!Number.isFinite(amt) || amt < 0) return fail(res, 400, 'Enter a valid amount.');
    const v = (k, cur2, n) => (b[k] === undefined ? cur2 : s(b[k], n).trim());
    await pool.query('UPDATE cd_transactions SET txn_date=$2, amount=$3, mode=$4, reference=$5, jv_no=$6, invoice_no=$7, note=$8' + (f.none ? '' : ', file_name=$9, file_mime=$10, file_data=$11') + ' WHERE id=$1',
      [id, d, amt, v('mode', cur.mode, 30), v('reference', cur.reference, 80), v('jvNo', cur.jv_no, 40), v('invoiceNo', cur.invoice_no, 40), v('note', cur.note, 300), ...(f.none ? [] : [f.name, f.mime, f.data])]);
    res.json({ ok: true });
  }));
  router.delete('/admin/transactions/:id', adminOnly, wrap(async (req, res) => {
    if (!(await needDeletePw(pool, req, res))) return;
    await pool.query('DELETE FROM cd_transactions WHERE id=$1', [Number(req.params.id)]); res.json({ ok: true });
  }));

  /* ---------- upgrade a student's plan (up only) ---------- */
  router.get('/admin/leads/:id/upgrade-quote', adminOnly, wrap(async (req, res) => {
    const lead = await leadFor(req, res, req.params.id); if (!lead) return;
    const d = (await pool.query('SELECT * FROM cd_detailed WHERE lead_id=$1', [lead.id])).rows[0];
    res.json({ quote: d ? await upgradeQuote(pool, lead, d) : null });
  }));
  router.post('/admin/leads/:id/upgrade', adminOnly, wrap(async (req, res) => {
    const lead = await leadFor(req, res, req.params.id); if (!lead) return;
    const b = req.body || {}, d = (await pool.query('SELECT * FROM cd_detailed WHERE lead_id=$1', [lead.id])).rows[0];
    if (!d || !planOf(d.plan_key)) return fail(res, 400, 'This student has no plan to upgrade.');
    const cur = planOf(d.plan_key), to = planOf(b.toPlan);
    if (!to || !upgradeTargets(cur).some(p => p.key === to.key)) return fail(res, 400, LEVEL_RANK[to && to.level] <= LEVEL_RANK[cur.level] ? 'A plan can only be upgraded, never downgraded.' : 'That plan is not available for this student.');
    const t = parseTxn(b); if (t.err) return fail(res, 400, t.err);
    const q = await upgradeQuote(pool, lead, d), opt = q.options.find(o => o.key === to.key);
    const name = await myName(req);
    const up = (await pool.query('INSERT INTO cd_upgrades (detailed_id,lead_id,from_plan,to_plan,list_price,credit,amount_due,by_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [d.id, lead.id, cur.key, to.key, opt.price, opt.credit, opt.amount, name])).rows[0].id;
    await insertTxn(req, { ...t, kind: 'upgrade', leadId: lead.id, planKey: to.key, upgradeId: up });
    // earlier deliverable ticks that no longer line up with the new plan's list are cleared; the school session stays as history
    const common = (() => { let i = 0; while (i < cur.deliverables.length && i < to.deliverables.length && cur.deliverables[i].t === to.deliverables[i].t) i++; return i; })();
    const marks = { ...(d.stages || {}) }; for (const k of Object.keys(marks)) { const m = /^x(\d+)$/.exec(k); if (m && Number(m[1]) >= common) delete marks[k]; }
    await pool.query('UPDATE cd_detailed SET plan_key=$2, stages=$3, plan_activated_at=CASE WHEN $4 THEN CURRENT_TIMESTAMP ELSE plan_activated_at END WHERE id=$1', [d.id, to.key, J(marks), isSchoolPlan(cur)]);
    await pool.query('INSERT INTO lead_meta (lead_key,plan_key,updated_at) VALUES ($1,$2,now()) ON CONFLICT (lead_key) DO UPDATE SET plan_key=EXCLUDED.plan_key, updated_at=now()', ['c:' + lead.id, to.key]).catch(() => {});
    await pool.query("UPDATE cd_leads SET status='plan_taken', access_closed_at=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND status NOT IN ('counselled')", [lead.id]).catch(() => {});
    res.json({ ok: true, plan: { key: to.key, name: to.name }, amountDue: opt.amount });
  }));


  /* ---------- school dashboard: participation, progress and (anonymous) career areas for one school ---------- */
  const CLS = ['VIII', 'IX', 'X', 'XI', 'XII'], baseCls = v => String(v || '').split(/[-\s]/)[0].toUpperCase();
  const stageOf = r => {
    const m = r.stages || {}, sc = m.sc && m.sc.status;
    if (r.plan_key && !String(r.plan_key).endsWith('-SCHOOL')) return 'upgraded';
    if (sc === 'done') return 'session_done';
    if (sc === 'scheduled') return 'session_booked';
    if (r.dstatus === 'approved') return 'report';
    if (r.dstatus === 'submitted') return 'review';
    if (r.part_a || r.dstatus === 'draft' || r.dstatus === 'returned') return r.part_a ? 'answering' : 'registered';
    return 'registered';
  };
  const STAGE_LABEL = { registered: 'Registered', answering: 'Answering', review: 'With counsellor', report: 'Report ready', session_booked: 'Session booked', session_done: 'Session done', upgraded: 'Upgraded' };
  router.get('/admin/school-dashboard/:id', adminOnly, wrap(async (req, res) => {
    const sc = (await pool.query('SELECT * FROM cd_schools WHERE id=$1', [Number(req.params.id)])).rows[0];
    if (!sc) return fail(res, 404, 'School not found.');
    const rows = (await pool.query(`SELECT l.id, l.student_name, l.class_label, l.student_code, l.created_at, l.top_areas, (l.answers IS NOT NULL) AS part_a, l.purged_at,
        d.status AS dstatus, d.plan_key, d.stages FROM cd_leads l LEFT JOIN cd_detailed d ON d.lead_id=l.id WHERE l.school_id=$1 ORDER BY l.class_label, l.student_name`, [sc.id])).rows;
    const head = sc.headcount || {}, live = rows.filter(r => !r.purged_at);
    const students = live.map(r => ({ id: r.id, code: r.student_code || '', name: r.student_name || '', cls: r.class_label || '', stage: stageOf(r), joinedOn: r.created_at }));
    const funnel = { registered: live.length, partA: live.filter(r => r.part_a).length, submitted: live.filter(r => ['submitted', 'approved'].includes(r.dstatus)).length,
      report: live.filter(r => r.dstatus === 'approved').length, session: students.filter(x => ['session_booked', 'session_done', 'upgraded'].includes(x.stage)).length, sessionDone: students.filter(x => x.stage === 'session_done' || x.stage === 'upgraded').length, upgraded: students.filter(x => x.stage === 'upgraded').length };
    const classes = CLS.map(c => { const mine = students.filter(x => baseCls(x.cls) === c), src = live.filter(r => baseCls(r.class_label) === c);
      return { cls: c, headcount: Number(head[c]) || 0, registered: mine.length, partA: src.filter(r => r.part_a).length, report: src.filter(r => r.dstatus === 'approved').length, sessionDone: mine.filter(x => x.stage === 'session_done' || x.stage === 'upgraded').length }; });
    // career areas most often in a student's top three; shown only when at least 5 students have answered (so no one can be picked out)
    const withAreas = live.filter(r => r.part_a && Array.isArray(r.top_areas) && r.top_areas.length), tally = {};
    withAreas.forEach(r => r.top_areas.slice(0, 3).forEach(a => { if (a && a.name) tally[a.name] = (tally[a.name] || 0) + 1; }));
    const areas = withAreas.length >= 5 ? Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, n]) => ({ name, n, pct: Math.round(100 * n / withAreas.length) })) : [];
    const total = CLS.reduce((a, c) => a + (Number(head[c]) || 0), 0);
    res.json({ school: { id: sc.id, code: sc.code, name: sc.name, city: sc.city || '', isOpen: sc.is_open }, expected: total, funnel, classes, areas, areaBase: withAreas.length, stageLabels: STAGE_LABEL, students });
  }));

  /* ---------- price list ---------- */
  router.get('/admin/prices', adminOnly, wrap(async (req, res) => {
    res.json({ prices: Object.values(PLANS).filter(p => p.level !== 'School').map(p => ({ key: p.key, product: p.product, level: p.level, classes: p.classes.join(', '), price: p.price, default: priceDefaults[p.key], months: p.months })), items: (await pool.query('SELECT id, name, applies, price, note FROM cd_price_items ORDER BY id')).rows.map(r => ({ id: r.id, name: r.name, applies: r.applies || '', price: Number(r.price), note: r.note || '' })) });
  }));
  // extra price lines you keep for reference (single sessions, workshops, school packages...)
  const priceItem = b => {
    const name = s(b.name, 100).trim(), price = Math.round(Number(b.price));
    if (name.length < 2) return { err: 'Enter a name for this price.' };
    if (!Number.isFinite(price) || price < 0 || price > 10000000) return { err: 'Enter a valid price in rupees.' };
    return { name, price, applies: s(b.applies, 80).trim(), note: s(b.note, 200).trim() };
  };
  router.post('/admin/price-items', adminOnly, wrap(async (req, res) => {
    const t = priceItem(req.body || {}); if (t.err) return fail(res, 400, t.err);
    const r = await pool.query('INSERT INTO cd_price_items (name,applies,price,note) VALUES ($1,$2,$3,$4) RETURNING id', [t.name, t.applies, t.price, t.note]);
    res.json({ ok: true, id: r.rows[0].id });
  }));
  router.patch('/admin/price-items/:id', adminOnly, wrap(async (req, res) => {
    const t = priceItem(req.body || {}); if (t.err) return fail(res, 400, t.err);
    const r = await pool.query('UPDATE cd_price_items SET name=$1, applies=$2, price=$3, note=$4, updated_at=CURRENT_TIMESTAMP WHERE id=$5 RETURNING id', [t.name, t.applies, t.price, t.note, Number(req.params.id)]);
    r.rows.length ? res.json({ ok: true }) : fail(res, 404, 'Not found.');
  }));
  router.delete('/admin/price-items/:id', adminOnly, wrap(async (req, res) => {
    if (!(await needDeletePw(pool, req, res))) return;
    await pool.query('DELETE FROM cd_price_items WHERE id=$1', [Number(req.params.id)]);
    res.json({ ok: true });
  }));
  router.put('/admin/prices', adminOnly, wrap(async (req, res) => {
    const b = req.body && req.body.prices || {};
    for (const [k, v] of Object.entries(b)) {
      if (!PLANS[k] || PLANS[k].level === 'School') continue;
      const n = Math.round(Number(v)); if (!Number.isFinite(n) || n < 0 || n > 1000000) return fail(res, 400, 'Enter a valid price for ' + PLANS[k].name + '.');
      await pool.query('INSERT INTO cd_plan_prices (plan_key,price,updated_at) VALUES ($1,$2,CURRENT_TIMESTAMP) ON CONFLICT (plan_key) DO UPDATE SET price=EXCLUDED.price, updated_at=CURRENT_TIMESTAMP', [k, n]);
    }
    await loadPrices(pool); res.json({ ok: true });
  }));

  /* ---------- access: close, reopen, extend, protect ---------- */
  router.post('/admin/leads/:id/access', staff, wrap(async (req, res) => {
    const lead = await leadFor(req, res, req.params.id); if (!lead) return;
    const b = req.body || {}, act = String(b.action || '');
    if (act === 'close') await pool.query('UPDATE cd_leads SET access_closed_at=CURRENT_TIMESTAMP, access_until=NULL WHERE id=$1', [lead.id]);
    else if (act === 'reopen') await pool.query('UPDATE cd_leads SET access_closed_at=NULL, access_until=NULL WHERE id=$1', [lead.id]);
    else if (act === 'extend') { const u = date(b.until); if (!u) return fail(res, 400, 'Choose the date until which the dashboard stays open.'); await pool.query('UPDATE cd_leads SET access_until=$2, access_closed_at=NULL WHERE id=$1', [lead.id, u]); }
    else if (act === 'hold' || act === 'unhold') { if (isCouns(req)) return fail(res, 403, 'Only an administrator can do this.'); await pool.query('UPDATE cd_leads SET retention_hold=$2 WHERE id=$1', [lead.id, act === 'hold']); }
    else if (act === 'wake') await restoreLead(pool, lead.id);
    else return fail(res, 400, 'Unknown action.');
    const l2 = (await pool.query('SELECT * FROM cd_leads WHERE id=$1', [lead.id])).rows[0], d = (await pool.query('SELECT * FROM cd_detailed WHERE lead_id=$1', [lead.id])).rows[0];
    res.json({ ok: true, access: accessState({ lead: l2, detailed: d, plan: d && planOf(d.plan_key), now: new Date() }) });
  }));

  /* ---------- retention panel ---------- */
  router.get('/admin/retention', adminOnly, wrap(async (req, res) => {
    const dry = await runRetention(pool, { dryRun: true });
    const rows = (await pool.query('SELECT l.*, d.plan_key AS dpk, d.stages AS dst, d.created_at AS dca, d.plan_activated_at AS dpa FROM cd_leads l LEFT JOIN cd_detailed d ON d.lead_id=l.id WHERE l.user_id IS NOT NULL AND l.purged_at IS NULL ORDER BY l.id LIMIT 20000')).rows;
    const soon = [], hold = [];
    for (const l of rows) {
      const plan = planOf(l.dpk), st = accessState({ lead: l, detailed: { stages: l.dst, plan_activated_at: l.dpa, created_at: l.dca }, plan, now: new Date() });
      const row = { id: String(l.id), code: l.student_code, name: l.student_name || '', cls: l.class_label || '', school: l.school_name || '', lastOpen: st.lastOpen, revokeOn: st.revokeOn, hold: l.retention_hold };
      if (st.state === 'locked') hold.push(row);
      else if (st.state === 'open' && st.daysLeft != null && st.daysLeft <= 30) soon.push(row);
    }
    const dm = await dormantMonths(pool);
    const counts = { dormant: Number((await pool.query('SELECT COUNT(*) AS n FROM cd_leads WHERE dormant_at IS NOT NULL')).rows[0].n), purged: Number((await pool.query('SELECT COUNT(*) AS n FROM cd_leads WHERE purged_at IS NOT NULL')).rows[0].n) };
    const log = (await pool.query('SELECT lead_id, student_code, kind, at FROM cd_purge_log ORDER BY id DESC LIMIT 30')).rows;
    res.json({ dormantMonths: dm, soon, hold, dueNow: dry.purged, dormantDue: dry.archived, counts, log });
  }));
  router.put('/admin/retention/settings', adminOnly, wrap(async (req, res) => {
    const n = Math.round(Number((req.body || {}).dormantMonths)); if (!Number.isFinite(n) || n < 3 || n > 240) return fail(res, 400, 'Choose between 3 and 240 months.');
    await pool.query("INSERT INTO cd_settings (key,value) VALUES ('dormant_months',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [String(n)]); res.json({ ok: true });
  }));
  router.post('/admin/retention/run', adminOnly, wrap(async (req, res) => {
    if (!(await needDeletePw(pool, req, res))) return;
    res.json(await runRetention(pool, {}));
  }));
}
export { DORMANT_DEFAULT_MONTHS };
