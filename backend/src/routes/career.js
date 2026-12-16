// Learning Curve: free Class VIII-XII student activity + staff back-office.
// Mounted at /api/career. Built as a factory so it can be tested against an in-memory Postgres.
import { needDeletePw } from '../utils/deletePw.js';
import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { properName } from '../utils/name.js';
import E from '../utils/careerEngine.js'; // same file the browser loads, so client and server scoring are identical
import { requireAuth, requireAdmin, requireStaff, optionalAuth } from '../middleware/auth.js';
import { buildReport } from '../utils/careerReport.js';
import { reportToXlsx } from '../utils/careerXlsx.js';
import { registerDetailed } from './careerDetailed.js';
import { registerAccounts, loadPrices } from './careerAccounts.js';
import { assignStudentCode } from '../utils/studentId.js';
import { schoolPlanKey } from '../utils/plans.js';
import { freeStatus } from '../utils/detailed.js';
import { runWatch, isRunning } from '../utils/examWatch.js';
import { toolboxSearch } from '../utils/toolboxSearch.js';


const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L: children copy these by hand
const newCode = n => Array.from(crypto.randomBytes(n), b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
const STOP = new Set(['THE', 'OF', 'AND', 'SCHOOL', 'PUBLIC', 'SR', 'SENIOR', 'SECONDARY', 'SEC', 'HIGH', 'INTERNATIONAL', 'VIDYALAYA']);
// a short school code that looks like the name: Sanskriti -> SANS, Army Public School Dhaula Kuan -> ARMY, APS Dhaula Kuan -> APSDK
const codeFromName = name => {
  const w = String(name || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean), k = w.filter(x => !STOP.has(x)), words = k.length ? k : w;
  if (!words.length) return '';
  const f = words[0]; return (f.length <= 4 ? f + words.slice(1).map(x => x[0]).join('') : f.slice(0, 4)).slice(0, 8);
};
const s = (v, n) => String(v == null ? '' : v).slice(0, n);
const csvCell = v => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const toCsv = (head, rows) => '﻿' + [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
const isUnique = e => e && (e.code === '23505' || /unique|duplicate/i.test(String(e.message)));
const MOBILE = /^[6-9]\d{9}$/, EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const LEAD_STATUS = ['fresh_lead', 'contacted', 'assessment_filled', 'counselling_booked', 'counselled', 'plan_taken', 'junked', 'new', 'interested', 'converted', 'not-interested'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createCareerRouter(pool) {
  const router = express.Router();

  // Per-IP guards. A whole school shares one public IP, so student limits are generous.
  const buckets = new Map();
  const hit = (key, max, windowMs) => { const now = Date.now(), a = (buckets.get(key) || []).filter(t => now - t < windowMs); a.push(now); buckets.set(key, a); return a.length > max; };
  const wrap = f => (req, res) => Promise.resolve(f(req, res)).catch(e => { console.error('career:', e.message); res.status(500).json({ error: 'Server error' }); });
  const getSchool = async code => (await pool.query('SELECT * FROM cd_schools WHERE code = $1', [s(code, 20).toUpperCase()])).rows[0];
  const fail = (res, code, error) => res.status(code).json({ error });

  /* ---------- PUBLIC: school link, submit, result ---------- */
  router.get('/school/:code', wrap(async (req, res) => {
    const sc = await getSchool(req.params.code);
    if (!sc) return fail(res, 404, 'We could not find this school link.');
    if (!sc.is_open) return fail(res, 403, 'This activity is not open right now.');
    res.json({ name: sc.name });
  }));

  router.post('/submit', wrap(async (req, res) => {
    if (hit('sub:' + req.ip, 3000, 3600e3)) return fail(res, 429, 'Too many requests. Please try again shortly.');
    const b = req.body || {}, sc = await getSchool(b.schoolCode);
    if (!sc || !sc.is_open || !sc.consent_at) return fail(res, 403, 'This activity is not open right now.');
    const name = properName(s(b.name, 60)), cls = s(b.classLabel, 5), section = s(b.section, 3).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const roll = s(b.roll, 10).trim().toUpperCase().replace(/[^A-Z0-9\-/]/g, '');
    if (name.length < 2 || !E.CLASSES.includes(cls) || !section || !roll) return fail(res, 400, 'Please check your name, class, section and roll number.');
    const band = E.bandOf(cls), stream = band === '1112' ? s(b.stream, 6) : '';
    if (band === '1112' && !E.STREAM_NAME[stream]) return fail(res, 400, 'Please choose your subject combination.');
    if (!E.validAnswers(b.answers, band, stream)) return fail(res, 400, 'Some answers are missing. Please go back and complete every question.');
    const dur = Number.isFinite(b.startedAt) && Number.isFinite(b.submittedAt) ? Math.max(0, Math.round((b.submittedAt - b.startedAt) / 1000)) : null;
    const sum = E.summarize(b.answers, cls, stream, dur);
    for (let attempt = 0; attempt < 6; attempt++) {
      const code = newCode(6);
      try {
        await pool.query(`INSERT INTO cd_submissions (school_id,name,class_label,section,roll_no,stream,result_code,answers,scores,top_areas,flags,duration_sec)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [sc.id, name, cls, section, roll, stream, code, JSON.stringify(b.answers), JSON.stringify(sum.scores), JSON.stringify(sum.topAreas), JSON.stringify(sum.flags), dur]);
        return res.json({ resultCode: code });
      } catch (e) {
        if (isUnique(e)) {
          if (/result_code/i.test(e.constraint || '') || /Key \(school_id,\s*result_code\)/i.test((e.detail || '') + String(e.message))) continue; // code collision: try another
          return fail(res, 409, 'An entry already exists for this class, section and roll number. Use "Check my result" instead.');
        }
        throw e;
      }
    }
    fail(res, 500, 'Please try again.');
  }));

  const findSubmission = async (sc, rollIn, codeIn) => {
    const roll = s(rollIn, 10).trim().toUpperCase().replace(/[^A-Z0-9\-/]/g, ''), code = s(codeIn, 8).trim().toUpperCase();
    if (!sc || !roll || !code) return null;
    return (await pool.query('SELECT id,name,class_label,section,stream,status,answers,top_areas FROM cd_submissions WHERE school_id=$1 AND roll_no=$2 AND result_code=$3', [sc.id, roll, code])).rows[0] || null;
  };
  router.post('/result', wrap(async (req, res) => {
    if (hit('res:' + req.ip, 3000, 600e3)) return fail(res, 429, 'Too many requests. Please try again shortly.');
    const b = req.body || {}, sc = await getSchool(b.schoolCode);
    if (!sc || !b.roll || !b.resultCode) return fail(res, 400, 'Please enter your roll number and result code.');
    const r = await findSubmission(sc, b.roll, b.resultCode);
    if (!r) return fail(res, 404, 'No match. Please check your roll number and result code.');
    if (r.status !== 'approved') return res.json({ status: 'pending' });
    res.json({ status: 'approved', name: r.name, classLabel: r.class_label, stream: r.stream, answers: r.answers });
  }));

  /* ---------- PUBLIC: lead capture (name, mobile, email) ---------- */
  // Every lead gets a Student ID (NS-<school code>-0001, or NS-IND-0001), the date registered and the class on that date.
  const insertLead = async l => {
    const r = await pool.query(`INSERT INTO cd_leads (source,school_id,contact_name,mobile,email,student_name,class_label,stream,top_areas,consent_at,assigned_to,answers,school_name,user_id,reg_class)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`, [l.source, l.schoolId || null, l.contactName, l.mobile, l.email || null, l.studentName ? properName(l.studentName) : null, l.classLabel || null, l.stream || null, JSON.stringify(l.topAreas || []), l.consentAt || null, l.assignedTo || null, l.answers ? JSON.stringify(l.answers) : null, l.schoolName || null, l.userId || null, l.classLabel || null]);
    await assignStudentCode(pool, r.rows[0].id).catch(() => {});
    return r;
  };

  /* ---------- SCHOOL LINKS ARE PAID: the student registers, answers Part A (free questions) then Part B, and a counsellor approves ---------- */
  const signFor = u => jwt.sign({ userId: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET || 'test-secret', { expiresIn: process.env.JWT_EXPIRY || '24h' });
  const cleanRoll = v => s(v, 10).trim().toUpperCase().replace(/[^A-Z0-9\-/]/g, ''), cleanSec = v => s(v, 3).toUpperCase().replace(/[^A-Z0-9]/g, '');
  // The student's login is school + class + section + roll + their own password, kept in an internal address nobody has to know.
  const schoolEmail = (sc, cls, sec, roll) => (sc.code + '.' + cls + '.' + sec + '.' + roll).toLowerCase().replace(/[^a-z0-9.\-]/g, '') + '@school.navasetu.local';
  router.post('/school-join', wrap(async (req, res) => {
    if (hit('sjoin:' + req.ip, 1500, 3600e3)) return fail(res, 429, 'Too many requests. Please try again shortly.');
    const b = req.body || {}, sc = await getSchool(b.schoolCode);
    if (!sc || !sc.is_open || !sc.consent_at) return fail(res, 403, 'This activity is not open right now.');
    const name = properName(s(b.name, 60)), cls = s(b.classLabel, 5), sec = cleanSec(b.section), roll = cleanRoll(b.roll), pw = s(b.password, 100), pm = s(b.parentMobile, 10).replace(/\D/g, '');
    if (name.length < 2 || !E.CLASSES.includes(cls) || !sec || !roll) return fail(res, 400, 'Please check your name, class, section and roll number.');
    if (pw.length < 6) return fail(res, 400, 'Please choose a password of at least 6 characters. You will need it to log in again.');
    if (pm && !MOBILE.test(pm)) return fail(res, 400, 'That parent mobile number does not look right. You can leave it blank.');
    if (!b.consent) return fail(res, 400, 'Please tick the box to confirm you have read this.');
    const email = schoolEmail(sc, cls, sec, roll), id = crypto.randomUUID();
    if ((await pool.query('SELECT id FROM users WHERE email=$1', [email])).rows[0]) return fail(res, 409, 'This class, section and roll number is already registered. Please use "Already registered: log in".');
    try { await pool.query("INSERT INTO users (id,email,password_hash,full_name,phone_number,role) VALUES ($1,$2,$3,$4,$5,'individual')", [id, email, await bcrypt.hash(pw, 10), name, pm || null]); }
    catch (e) { if (isUnique(e)) return fail(res, 409, 'This class, section and roll number is already registered. Please use "Already registered: log in".'); throw e; }
    const lr = await insertLead({ source: 'school', schoolId: sc.id, contactName: 'Via school', mobile: pm, studentName: name, schoolName: sc.name, classLabel: cls + '-' + sec, consentAt: new Date(), userId: id });
    await pool.query('INSERT INTO cd_detailed (lead_id,user_id,band,stream,answers,status,plan_key,plan_activated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,CURRENT_TIMESTAMP)', [lr.rows[0].id, id, E.bandOf(cls), '', '{}', 'draft', schoolPlanKey(E.bandOf(cls))]);
    res.json({ success: true, accessToken: signFor({ id, email, role: 'individual' }) });
  }));
  router.post('/school-login', wrap(async (req, res) => {
    const b = req.body || {}, sc = await getSchool(b.schoolCode), cls = s(b.classLabel, 5), sec = cleanSec(b.section), roll = cleanRoll(b.roll);
    if (hit('sslogin:' + req.ip, 600, 600e3) || hit('sslogin:' + (sc ? sc.code : '') + roll, 10, 600e3)) return fail(res, 429, 'Too many attempts. Please wait a few minutes and try again.');
    if (!sc || !E.CLASSES.includes(cls) || !sec || !roll || !b.password) return fail(res, 400, 'Please enter your class, section, roll number and password.');
    const u = (await pool.query("SELECT * FROM users WHERE email=$1 AND role='individual'", [schoolEmail(sc, cls, sec, roll)])).rows[0];
    if (!u || !u.password_hash || !(await bcrypt.compare(s(b.password, 100), u.password_hash))) return fail(res, 401, 'Class, section, roll number or password is not right.');
    if (u.status === 'inactive') return fail(res, 403, 'This account has been blocked. Please contact NavaSetu support.');
    res.json({ success: true, accessToken: signFor(u) });
  }));
  // Save the free questionnaire (Part A) for a signed-in student who is on the paid path (school link or access code)
  router.put('/free', requireAuth, wrap(async (req, res) => {
    const lead = (await pool.query('SELECT * FROM cd_leads WHERE user_id=$1 ORDER BY id DESC LIMIT 1', [req.user.userId])).rows[0];
    if (!lead) return fail(res, 400, 'Please complete your registration first.');
    const b = req.body || {}, cls = String(lead.class_label || '').split('-')[0], band = E.bandOf(cls);
    if (!E.CLASSES.includes(cls)) return fail(res, 400, 'Your class is not set.');
    const stream = band === '1112' ? (s(b.stream, 6) || lead.stream || '') : '';
    if (band === '1112' && !E.STREAM_NAME[stream]) return fail(res, 400, 'Please choose your subject combination.');
    if (!E.validAnswers(b.answers, band, stream)) return fail(res, 400, 'Some answers are missing. Please go back and complete every question.');
    const sum = E.summarize(b.answers, cls, stream, null);
    await pool.query('UPDATE cd_leads SET answers=$2, stream=$3, top_areas=$4, updated_at=CURRENT_TIMESTAMP WHERE id=$1', [lead.id, JSON.stringify(b.answers), stream || null, JSON.stringify(sum.topAreas.map(a => ({ name: a.name, score: a.score })))]);
    await pool.query("UPDATE cd_detailed SET stream=$2 WHERE lead_id=$1 AND status IN ('draft','returned')", [lead.id, stream]);
    res.json({ ok: true });
  }));

  const demoAnswers = b => { // keep the demo student's answers so staff can open their report; only if they are a complete, valid set
    try { const cls = s(b.classLabel, 5), st = E.bandOf(cls) === '1112' ? s(b.stream, 6) : ''; return E.CLASSES.includes(cls) && E.validAnswers(b.answers, E.bandOf(cls), st) ? b.answers : null; } catch (e) { return null; }
  };
  router.post('/lead', optionalAuth, wrap(async (req, res) => { // public demo: parent details up front, with consent
    if (hit('lead:' + req.ip, 200, 3600e3)) return fail(res, 429, 'Too many requests.');
    const b = req.body || {};
    if (!b.consentAt || !MOBILE.test(s(b.parentPhone, 10)) || s(b.parentName, 80).trim().length < 2 || s(b.studentName, 80).trim().length < 2 || s(b.schoolName, 100).trim().length < 3) return fail(res, 400, 'consent, the student name, the school, a parent name and a valid mobile are required');
    const email = s(b.parentEmail, 120).trim();
    const uid = req.user && UUID.test(String(req.user.userId)) ? req.user.userId : null;
    const lead = { source: 'demo', contactName: s(b.parentName, 80).trim(), mobile: s(b.parentPhone, 10), email: EMAIL.test(email) ? email : '', studentName: properName(s(b.studentName, 80)), schoolName: s(b.schoolName, 100).trim(), classLabel: s(b.classLabel, 20),
      stream: s(b.stream, 40), topAreas: (Array.isArray(b.topAreas) ? b.topAreas : []).slice(0, 3).map(a => ({ name: s(a.area || a.name, 60), score: Number(a.score) || 0 })), consentAt: new Date(b.consentAt), answers: demoAnswers(b), userId: uid };
    const prev = uid ? (await pool.query('SELECT id FROM cd_leads WHERE user_id=$1 ORDER BY id DESC LIMIT 1', [uid])).rows[0] : null;
    if (prev) await pool.query('UPDATE cd_leads SET contact_name=$1,mobile=$2,email=$3,student_name=$4,class_label=$5,stream=$6,top_areas=$7,answers=$8,school_name=$9,updated_at=CURRENT_TIMESTAMP WHERE id=$10', [lead.contactName, lead.mobile, lead.email || null, lead.studentName, lead.classLabel || null, lead.stream || null, JSON.stringify(lead.topAreas), lead.answers ? JSON.stringify(lead.answers) : null, lead.schoolName || null, prev.id]);
    else await insertLead(lead);
    res.json({ ok: true });
  }));

  // school activity: optional "call us" contact left by the family, proved by roll number + result code. The school never sees this.
  router.post('/school-lead', wrap(async (req, res) => {
    if (hit('slead:' + req.ip, 600, 3600e3)) return fail(res, 429, 'Too many requests. Please try again shortly.');
    const b = req.body || {}, sc = await getSchool(b.schoolCode), sub = await findSubmission(sc, b.roll, b.resultCode);
    if (!sub) return fail(res, 404, 'We could not match your roll number and result code.');
    const name = s(b.contactName, 80).trim(), mobile = s(b.mobile, 10), email = s(b.email, 120).trim();
    if (name.length < 2) return fail(res, 400, "Please enter the parent or guardian's name.");
    if (!MOBILE.test(mobile)) return fail(res, 400, 'Please enter a valid 10-digit mobile number.');
    if (email && !EMAIL.test(email)) return fail(res, 400, 'That email address does not look right.');
    if (!b.consent) return fail(res, 400, 'A parent or guardian needs to agree before we can contact them.');
    const label = sub.class_label + '-' + sub.section;
    const dup = (await pool.query('SELECT id FROM cd_leads WHERE source=$1 AND school_id=$2 AND student_name=$3 AND class_label=$4 AND mobile=$5', ['school', sc.id, sub.name, label, mobile])).rows[0];
    if (dup) { await pool.query('UPDATE cd_leads SET contact_name=$1, email=$2, updated_at=CURRENT_TIMESTAMP WHERE id=$3', [name, email || null, dup.id]); return res.json({ ok: true }); }
    await insertLead({ source: 'school', schoolId: sc.id, contactName: name, mobile, email, studentName: sub.name, classLabel: label, stream: sub.stream, topAreas: sub.top_areas, consentAt: new Date(), answers: sub.answers });
    res.json({ ok: true });
  }));

  /* ---------- live check of official exam sites ---------- */
  // students: only which exams to double-check, never any detail
  router.get('/exam-watch/public', wrap(async (req, res) => {
    const rows = (await pool.query('SELECT exam_id, ok, review_status, checked_at FROM exam_watch')).rows;
    res.json({ checkedAt: rows.reduce((m, r) => (r.checked_at && (!m || r.checked_at > m) ? r.checked_at : m), null), review: rows.filter(r => r.review_status === 'review').map(r => r.exam_id), unreachable: rows.filter(r => !r.ok).map(r => r.exam_id) });
  }));

  /* ---------- STAFF (admins and counsellors) ---------- */
  const staff = [requireAuth, requireStaff], adminOnly = [requireAuth, requireAdmin];

  const schoolOut = r => ({ id: r.id, code: r.code, name: r.name, city: r.city, headcount: r.headcount || {}, isOpen: r.is_open, consentBy: r.consent_by, consentAt: r.consent_at, consentNote: r.consent_note, createdAt: r.created_at, counts: r.counts, joined: r.joined || {}, feePerStudent: r.fee_per_student == null ? null : Number(r.fee_per_student) });
  router.get('/admin/schools', staff, wrap(async (req, res) => {
    const rows = (await pool.query('SELECT * FROM cd_schools ORDER BY id DESC')).rows;
    const cnt = (await pool.query('SELECT school_id, status, COUNT(*) AS n FROM cd_submissions GROUP BY school_id, status')).rows;
    const jn = (await pool.query('SELECT school_id, class_label, COUNT(*) AS n FROM cd_leads WHERE school_id IS NOT NULL GROUP BY school_id, class_label')).rows;
    rows.forEach(r => { r.joined = {}; jn.filter(j => j.school_id === r.id).forEach(j => { const k = String(j.class_label || '').split('-')[0]; r.joined[k] = (r.joined[k] || 0) + Number(j.n); }); });
    rows.forEach(r => { r.counts = { pending: 0, approved: 0, held: 0 }; cnt.filter(c => c.school_id === r.id).forEach(c => { r.counts[c.status] = Number(c.n); }); });
    res.json({ schools: rows.map(schoolOut) });
  }));
  const cleanFee = v => (v === '' || v == null ? null : Math.max(0, Math.min(100000, Math.round(Number(v)) || 0)));
  const cleanHead = h => Object.fromEntries(E.CLASSES.filter(c => h && Number(h[c]) > 0).map(c => [c, Math.min(5000, Math.round(Number(h[c])))]));
  router.post('/admin/schools', adminOnly, wrap(async (req, res) => {
    const b = req.body || {}, name = s(b.name, 100).trim();
    if (name.length < 3) return fail(res, 400, 'School name is required.');
    let code = s(b.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) { const base = codeFromName(name) || newCode(4); code = base; for (let n = 2; n < 50 && (code === 'IND' || (await pool.query('SELECT 1 FROM cd_schools WHERE code=$1', [code])).rows.length); n++) code = base + n; }
    if (code === 'IND') return fail(res, 400, 'IND is kept for students who join on their own. Please choose another school code.');
    const fee = cleanFee(b.feePerStudent);
    try {
      const r = await pool.query('INSERT INTO cd_schools (code,name,city,headcount,fee_per_student) VALUES ($1,$2,$3,$4,$5) RETURNING *', [code, name, s(b.city, 60), JSON.stringify(cleanHead(b.headcount)), fee]);
      res.json({ school: schoolOut(r.rows[0]) });
    } catch (e) { if (isUnique(e)) return fail(res, 409, 'That school code is already used.'); throw e; }
  }));
  router.patch('/admin/schools/:id', adminOnly, wrap(async (req, res) => {
    const id = Number(req.params.id), b = req.body || {};
    const cur = (await pool.query('SELECT * FROM cd_schools WHERE id=$1', [id])).rows[0];
    if (!cur) return fail(res, 404, 'Not found');
    let consentAt = cur.consent_at, consentBy = cur.consent_by, consentNote = cur.consent_note;
    if (b.consent) { consentBy = s(b.consent.by, 100).trim(); consentNote = s(b.consent.note, 300); consentAt = consentBy ? new Date(b.consent.date || Date.now()) : null; }
    const isOpen = b.isOpen === undefined ? cur.is_open : !!b.isOpen;
    if (isOpen && !consentAt) return fail(res, 400, "Record the school's parental-consent confirmation before opening the activity.");
    const fee = b.feePerStudent === undefined ? cur.fee_per_student : cleanFee(b.feePerStudent);
    if (b.code !== undefined) {
      const nc = s(b.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (nc.length < 2) return fail(res, 400, 'Enter a school code of 2 to 12 letters or digits.');
      if (nc === 'IND') return fail(res, 400, 'IND is kept for students who join on their own. Please choose another school code.');
      if (nc !== cur.code) {
        if ((await pool.query('SELECT 1 FROM cd_schools WHERE code=$1', [nc])).rows.length) return fail(res, 409, 'That school code is already used.');
        await pool.query('UPDATE cd_schools SET code=$1 WHERE id=$2', [nc, id]);
        // student IDs of this school follow the new code
        const old = 'NS-' + cur.code + '-';
        for (const l of (await pool.query('SELECT id, student_code FROM cd_leads WHERE school_id=$1', [id])).rows) if (l.student_code && l.student_code.startsWith(old)) await pool.query('UPDATE cd_leads SET student_code=$1 WHERE id=$2', ['NS-' + nc + '-' + l.student_code.slice(old.length), l.id]);
        await pool.query('UPDATE cd_id_seq SET prefix=$1 WHERE prefix=$2', ['NS-' + nc, 'NS-' + cur.code]).catch(() => {});
      }
    }
    const r = await pool.query('UPDATE cd_schools SET name=$1, city=$2, headcount=$3, is_open=$4, consent_by=$5, consent_at=$6, consent_note=$7, fee_per_student=$9 WHERE id=$8 RETURNING *',
      [b.name ? s(b.name, 100) : cur.name, b.city === undefined ? cur.city : s(b.city, 60), JSON.stringify(b.headcount ? cleanHead(b.headcount) : cur.headcount), isOpen, consentBy, consentAt, consentNote, id, fee]);
    res.json({ school: schoolOut(r.rows[0]) });
  }));
  router.delete('/admin/schools/:id', adminOnly, wrap(async (req, res) => {
    if (!(await needDeletePw(pool, req, res))) return;
    const id = Number(req.params.id);
    await pool.query('UPDATE cd_leads SET school_id = NULL WHERE school_id = $1', [id]);
    await pool.query('DELETE FROM cd_schools WHERE id=$1', [id]); res.json({ ok: true });
  }));

  const subOut = r => ({ id: String(r.id), schoolId: r.school_id, name: r.name, cls: r.class_label, section: r.section, roll: r.roll_no, stream: r.stream, status: r.status,
    resultCode: r.result_code, flags: r.flags, topAreas: r.top_areas, durationSec: r.duration_sec, createdAt: r.created_at, releasedAt: r.released_at });
  router.get('/admin/submissions', staff, wrap(async (req, res) => {
    const q = req.query, args = [], w = [];
    if (q.schoolId) { args.push(Number(q.schoolId)); w.push('school_id=$' + args.length); }
    if (q.cls) { args.push(s(q.cls, 5)); w.push('class_label=$' + args.length); }
    if (q.status) { args.push(s(q.status, 10)); w.push('status=$' + args.length); }
    let rows = (await pool.query(`SELECT id,school_id,name,class_label,section,roll_no,result_code,stream,status,flags,top_areas,duration_sec,created_at,released_at FROM cd_submissions ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY class_label, section, roll_no`, args)).rows;
    if (q.flagged === '1') rows = rows.filter(r => r.flags.some(f => f !== 'flat-profile'));
    res.json({ total: rows.length, submissions: rows.slice(0, 5000).map(subOut) });
  }));
  const setStatus = async (ids, status) => {
    let n = 0;
    for (let i = 0; i < ids.length; i += 400) {
      const chunk = ids.slice(i, i + 400).map(Number).filter(Number.isInteger); if (!chunk.length) continue;
      const ph = chunk.map((_, k) => '$' + (k + 3)).join(',');
      const r = await pool.query(`UPDATE cd_submissions SET status=$1, released_at=${status === 'approved' ? 'CURRENT_TIMESTAMP' : 'NULL'} WHERE status<>$2 AND id IN (${ph})`, [status, status, ...chunk]);
      n += r.rowCount;
    }
    return n;
  };
  router.post('/admin/approve', staff, wrap(async (req, res) => {
    const b = req.body || {}; let ids = Array.isArray(b.ids) ? b.ids : [];
    if (b.schoolId && b.clean) { // every pending submission without a quality flag (flat-profile is informational only)
      const rows = (await pool.query("SELECT id, flags FROM cd_submissions WHERE school_id=$1 AND status='pending'", [Number(b.schoolId)])).rows;
      ids = rows.filter(r => !r.flags.some(f => f !== 'flat-profile')).map(r => r.id);
    }
    res.json({ updated: await setStatus(ids, 'approved') });
  }));
  router.post('/admin/hold', staff, wrap(async (req, res) => res.json({ updated: await setStatus(Array.isArray((req.body || {}).ids) ? req.body.ids : [], 'held') })));
  router.get('/admin/submissions/:id', staff, wrap(async (req, res) => {
    const r = (await pool.query('SELECT * FROM cd_submissions WHERE id=$1', [Number(req.params.id)])).rows[0];
    if (!r) return fail(res, 404, 'Not found');
    res.json({ submission: { ...subOut(r), resultCode: r.result_code, scores: r.scores, answers: r.answers } });
  }));
  router.delete('/admin/submissions/:id', adminOnly, wrap(async (req, res) => { // erase one child's data on request
    const r = await pool.query('DELETE FROM cd_submissions WHERE id=$1', [Number(req.params.id)]); res.json({ deleted: r.rowCount });
  }));
  router.get('/admin/codes.csv', staff, wrap(async (req, res) => {
    const rows = (await pool.query("SELECT class_label,section,roll_no,name,result_code FROM cd_submissions WHERE school_id=$1 AND status='approved' ORDER BY class_label,section,roll_no", [Number(req.query.schoolId)])).rows;
    res.type('text/csv').attachment('result-codes.csv').send(toCsv(['Class', 'Section', 'Roll no', 'Name', 'Result code'], rows.map(r => [r.class_label, r.section, r.roll_no, r.name, r.result_code])));
  }));
  router.get('/admin/followup.csv', staff, wrap(async (req, res) => {
    const rows = (await pool.query('SELECT class_label,section,roll_no,name,status,flags,top_areas FROM cd_submissions WHERE school_id=$1 ORDER BY class_label,section,roll_no', [Number(req.query.schoolId)])).rows.filter(r => r.flags.length);
    res.type('text/csv').attachment('followup.csv').send(toCsv(['Class', 'Section', 'Roll no', 'Name', 'Status', 'Flags', 'Top areas'], rows.map(r => [r.class_label, r.section, r.roll_no, r.name, r.status, r.flags.join('; '), r.top_areas.map(a => a.name).join('; ')])));
  }));

  /* ----- Report: anonymous aggregate for the school ----- */
  const loadReport = async id => {
    const sc = (await pool.query('SELECT * FROM cd_schools WHERE id=$1', [Number(id)])).rows[0]; if (!sc) return null;
    const subs = (await pool.query('SELECT class_label,stream,status,scores,top_areas,flags FROM cd_submissions WHERE school_id=$1', [sc.id])).rows;
    return buildReport(sc, subs);
  };
  router.get('/admin/report/:id', staff, wrap(async (req, res) => { const r = await loadReport(req.params.id); r ? res.json({ report: r }) : fail(res, 404, 'Not found'); }));
  router.get('/admin/report/:id/xlsx', staff, wrap(async (req, res) => {
    const r = await loadReport(req.params.id); if (!r) return fail(res, 404, 'Not found');
    const ps = (await pool.query('SELECT org_name, logo_data, logo_mime FROM platform_settings WHERE id = 1')).rows[0] || {};
    const logo = ps.logo_data && /^image\/(png|jpeg)$/.test(ps.logo_mime) ? { mime: ps.logo_mime, b64: ps.logo_data } : null;
    const buf = await reportToXlsx(r, { orgName: ps.org_name || 'NavaSetu Initiatives', logo });
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').attachment(`${r.school.code}-career-discovery-report.xlsx`).send(Buffer.from(buf));
  }));

  /* ----- Leads: admins see all; counsellors see only leads assigned to them (same rule as the main CRM) ----- */
  const isCouns = req => req.user.role === 'counsellor';
  // Student login: the registered email OR the registered mobile number, plus password
  router.post('/login', wrap(async (req, res) => {
    const b = req.body || {}, id = s(b.id, 120).trim().toLowerCase(), pw = s(b.password, 100);
    if (hit('slogin:' + req.ip, 60, 600e3) || hit('slogin:' + id, 10, 600e3)) return fail(res, 429, 'Too many attempts. Please wait a few minutes and try again.');
    if (!id || !pw) return fail(res, 400, 'Please enter your registered email or mobile number, and your password.');
    let rows;
    if (id.includes('@')) rows = (await pool.query("SELECT * FROM users WHERE email = $1 AND role = 'individual'", [id])).rows;
    else {
      const m = id.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
      if (!MOBILE.test(m)) return fail(res, 400, 'Please enter a valid registered email or 10-digit mobile number.');
      rows = (await pool.query("SELECT * FROM users WHERE role = 'individual' AND phone_number LIKE $1", ['%' + m])).rows;
    }
    for (const u of rows) {
      if (!u.password_hash || !(await bcrypt.compare(pw, u.password_hash))) continue;
      if (u.status === 'inactive') return fail(res, 403, 'This account has been blocked. Please contact NavaSetu support.');
      const accessToken = jwt.sign({ userId: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET || 'test-secret', { expiresIn: process.env.JWT_EXPIRY || '24h' });
      return res.json({ success: true, user: { id: u.id, email: u.email, fullName: u.full_name, role: u.role }, accessToken });
    }
    fail(res, 401, 'Invalid login or password.');
  }));

  // Student chooses a new password with the one-time code a counsellor generated for them (works for every kind of student login)
  router.post('/reset-password', wrap(async (req, res) => {
    const b = req.body || {}, raw = s(b.code, 20).toUpperCase().replace(/[^A-Z0-9]/g, ''), pw = s(b.password, 100), idRaw = s(b.id, 120).trim().toLowerCase();
    if (hit('rst:' + req.ip, 30, 3600e3)) return fail(res, 429, 'Too many attempts. Please try again later.');
    if (!idRaw) return fail(res, 400, 'Please enter your registered email, mobile number or roll number.');
    if (raw.length !== 8) return fail(res, 400, 'Please enter the 8-character reset code from NavaSetu.');
    if (pw.length < 6) return fail(res, 400, 'Please choose a password of at least 6 characters.');
    const m10 = idRaw.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, ''), isMob = !idRaw.includes('@') && /^[6-9]\d{9}$/.test(m10), roll = idRaw.replace(/[^a-z0-9\-]/g, '');
    const bad = () => fail(res, 400, 'This code is not valid for that email or mobile number, has expired, or was already used. Please check both, or ask NavaSetu for a new code on 8448835109.');
    const h = crypto.createHash('sha256').update(raw).digest('hex');
    const r = (await pool.query('SELECT id, user_id, lead_id FROM password_resets WHERE code_hash=$1 AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP', [h])).rows[0];
    if (!r) return bad();
    if (r.user_id) {
      const u = (await pool.query("SELECT id, email, phone_number FROM users WHERE id=$1 AND role='individual'", [r.user_id])).rows[0]; if (!u) return bad();
      const leads = (await pool.query('SELECT mobile FROM cd_leads WHERE user_id=$1', [u.id])).rows, last10 = v => String(v || '').replace(/\D/g, '').slice(-10);
      const okId = idRaw.includes('@') ? String(u.email).toLowerCase() === idRaw
        : isMob ? (last10(u.phone_number) === m10 || leads.some(l => last10(l.mobile) === m10))
        : (String(u.email).endsWith('@school.navasetu.local') && String(u.email).split('@')[0].split('.').pop() === roll);
      if (!okId) return bad();
      await pool.query('UPDATE users SET password_hash=$2 WHERE id=$1', [u.id, await bcrypt.hash(pw, 10)]);
      await pool.query('UPDATE password_resets SET used_at=CURRENT_TIMESTAMP WHERE id=$1', [r.id]);
      return res.json({ ok: true, loginWith: 'your registered email or mobile number' });
    }
    // the code was issued for a student who had no login yet: it creates one, linked to the existing lead and reports
    const l = (await pool.query('SELECT * FROM cd_leads WHERE id=$1', [r.lead_id])).rows[0]; if (!l) return bad();
    const lm = String(l.mobile || '').replace(/\D/g, '').slice(-10);
    if (!(idRaw.includes('@') ? String(l.email || '').toLowerCase() === idRaw : isMob && lm === m10)) return bad();
    let email = (l.email && /^[^@\s]+@[^@\s]+$/.test(l.email) ? String(l.email).toLowerCase() : 'm' + lm + '@students.navasetu.local');
    if ((await pool.query('SELECT 1 FROM users WHERE email=$1', [email])).rows[0]) email = 'm' + lm + '.' + l.id + '@students.navasetu.local';
    const id = crypto.randomUUID();
    await pool.query("INSERT INTO users (id,email,password_hash,full_name,phone_number,role) VALUES ($1,$2,$3,$4,$5,'individual')", [id, email, await bcrypt.hash(pw, 10), s(properName(l.student_name) || l.contact_name || 'Student', 100), lm]);
    await pool.query('UPDATE cd_leads SET user_id=$2 WHERE id=$1', [l.id, id]);
    await pool.query('UPDATE cd_detailed SET user_id=$2 WHERE lead_id=$1', [l.id, id]);
    await pool.query('UPDATE password_resets SET used_at=CURRENT_TIMESTAMP WHERE id=$1', [r.id]);
    res.json({ ok: true, created: true, loginWith: 'your mobile number ' + lm });
  }));

  // eduWatch: short education updates the team posts; shown on every student's dashboard
  router.get('/updates', wrap(async (req, res) => {
    const rows = (await pool.query('SELECT id, category, title, link, created_at FROM cd_updates WHERE published = true ORDER BY created_at DESC, id DESC LIMIT 6')).rows;
    res.json({ updates: rows.map(r => ({ id: String(r.id), category: r.category, title: r.title, link: r.link || '', at: r.created_at })) });
  }));
  router.get('/admin/updates', adminOnly, wrap(async (req, res) => {
    const rows = (await pool.query('SELECT * FROM cd_updates ORDER BY created_at DESC, id DESC LIMIT 200')).rows;
    res.json({ updates: rows.map(r => ({ id: String(r.id), category: r.category, title: r.title, link: r.link || '', published: r.published, at: r.created_at })) });
  }));
  router.post('/admin/updates', adminOnly, wrap(async (req, res) => {
    const b = req.body || {}, title = s(b.title, 160).trim(), cat = ['Exam', 'Scholarship', 'Admissions', 'Career', 'Policy'].includes(b.category) ? b.category : 'Career', link = s(b.link, 300).trim();
    if (title.length < 5) return fail(res, 400, 'Please write the update (at least 5 characters).');
    if (link && !/^https?:\/\//i.test(link)) return fail(res, 400, 'The link must start with http:// or https://');
    const r = (await pool.query('INSERT INTO cd_updates (category, title, link) VALUES ($1,$2,$3) RETURNING id', [cat, title, link || null])).rows[0];
    res.json({ ok: true, id: String(r.id) });
  }));
  router.delete('/admin/updates/:id', adminOnly, wrap(async (req, res) => {
    if (!(await needDeletePw(pool, req, res))) return; await pool.query('DELETE FROM cd_updates WHERE id=$1', [Number(req.params.id)]); res.json({ ok: true });
  }));

  registerDetailed(router, { pool, wrap, fail, staff, hit, newCode, isCouns, s });
  registerAccounts(router, { pool, wrap, fail, staff, adminOnly, isCouns, s, hit });
  loadPrices(pool).catch(() => {});

  // A signed-in student gets their own saved result back (login id + password, same as the other two apps)
  router.get('/me', requireAuth, wrap(async (req, res) => {
    const r = (await pool.query('SELECT l.*, a.full_name AS c_name, a.display_title AS c_title, a.profile_photo AS c_photo, a.phone_number AS c_phone FROM cd_leads l LEFT JOIN users a ON a.id = l.assigned_to WHERE l.user_id=$1 ORDER BY l.id DESC LIMIT 1', [req.user.userId])).rows[0];
    if (!r) return res.json({ lead: null, counsellor: null, detailed: 'none' });
    const dd = (await pool.query('SELECT status FROM cd_detailed WHERE lead_id=$1', [r.id])).rows[0];
    res.json({
      detailed: dd ? dd.status : 'none', freeDone: freeStatus(r).ok, source: r.source,
      lead: { studentName: properName(r.student_name || ''), classLabel: r.class_label || '', stream: r.stream || '', schoolName: r.school_name || '', parentName: r.contact_name || '', mobile: r.mobile || '', answers: r.answers || null },
      counsellor: r.c_name ? { name: r.c_name, title: r.c_title || 'Career Counsellor, NavaSetu', photo: r.c_photo || '', phone: (() => { const d = String(r.c_phone || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; })() } : null
    });
  }));

  // Admin: counsellor display profile (title + photo) shown to the students they are assigned to
  // Toolbox search for counsellors and admins: NavaSetu's own material only
  router.get('/admin/toolbox/search', staff, wrap(async (req, res) => {
    await import('../../public/exam-guide.js');
    const q = s(req.query.q, 120).trim();
    if (q.length < 2) return res.json({ q, results: [] });
    res.json({ q, results: await toolboxSearch(pool, q, globalThis.NSEXAMS) });
  }));
  router.get('/admin/exam-watch', staff, wrap(async (req, res) => {
    res.json({ running: isRunning(), rows: (await pool.query("SELECT exam_id AS id, name, url, status, ok, title, dates, max_year AS \"maxYear\", checked_at AS \"checkedAt\", changed_at AS \"changedAt\", review_status AS \"reviewStatus\", reviewed_at AS \"reviewedAt\", reviewed_by AS \"reviewedBy\", note FROM exam_watch ORDER BY (review_status='review') DESC, ok ASC, name")).rows });
  }));
  router.post('/admin/exam-watch/run', adminOnly, wrap(async (req, res) => {
    if (isRunning()) return res.json({ ok: true, running: true });
    runWatch(pool).catch(e => console.error('exam-watch:', e.message));
    res.json({ ok: true, started: true });
  }));
  router.post('/admin/exam-watch/:id/reviewed', staff, wrap(async (req, res) => {
    const r = await pool.query("UPDATE exam_watch SET review_status='ok', reviewed_at=CURRENT_TIMESTAMP, reviewed_by=$2 WHERE exam_id=$1 RETURNING exam_id", [s(req.params.id, 40), s(req.user && (req.user.name || req.user.email || req.user.id), 80)]);
    if (!r.rowCount) return fail(res, 404, 'Not found.');
    res.json({ ok: true });
  }));
  router.get('/admin/counsellor-profiles', adminOnly, wrap(async (req, res) => {
    const rows = (await pool.query("SELECT id, full_name, email, role, display_title, profile_photo, phone_number FROM users WHERE role IN ('counsellor','platform_admin') ORDER BY role, full_name")).rows;
    res.json({ staff: rows.map(u => ({ id: u.id, name: u.full_name, email: u.email, role: u.role, title: u.display_title || '', photo: u.profile_photo || '', phone: String(u.phone_number || '').replace(/\D/g, '').slice(-10) })) });
  }));
  router.put('/admin/counsellor-profiles/:id', adminOnly, wrap(async (req, res) => {
    const b = req.body || {}, title = s(b.title, 80).trim(); let photo = b.photo === undefined ? undefined : String(b.photo || '');
    if (photo && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 160000)) return fail(res, 400, 'The photo must be a small JPEG, PNG or WebP image.');
    const u = (await pool.query("SELECT id FROM users WHERE id=$1 AND role IN ('counsellor','platform_admin')", [req.params.id])).rows[0];
    if (!u) return fail(res, 404, 'Not found');
    if (b.phone !== undefined) { const d = String(b.phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''); if (d && !/^[6-9]\d{9}$/.test(d)) return fail(res, 400, 'Enter a 10-digit Indian mobile number.'); await pool.query('UPDATE users SET phone_number=$1 WHERE id=$2', [d || null, u.id]); }
    if (photo === undefined) await pool.query('UPDATE users SET display_title=$1 WHERE id=$2', [title || null, u.id]);
    else await pool.query('UPDATE users SET display_title=$1, profile_photo=$2 WHERE id=$3', [title || null, photo || null, u.id]);
    res.json({ ok: true });
  }));

  // Staff set a new temporary password for a student's account; shown once
  router.post('/admin/leads/:id/reset-password', staff, wrap(async (req, res) => {
    const l = (await pool.query('SELECT * FROM cd_leads WHERE id=$1', [Number(req.params.id)])).rows[0];
    if (!l || (isCouns(req) && l.assigned_to !== req.user.userId)) return fail(res, 404, 'Not found');
    if (!l.user_id) return fail(res, 400, 'This lead has no student login to reset.');
    const pw = newCode(8), u = (await pool.query('UPDATE users SET password_hash=$1 WHERE id=$2 RETURNING email', [await bcrypt.hash(pw, 10), l.user_id])).rows[0];
    if (!u) return fail(res, 404, 'The student account no longer exists.');
    try { await pool.query("INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id) VALUES ($1,'student_password_reset','cd_lead',$2)", [req.user.userId, String(l.id)]); } catch (e) { /* audit is best effort */ }
    res.json({ ok: true, loginEmail: u.email, mobile: l.mobile, password: pw });
  }));

  const leadOut = r => ({ id: String(r.id), createdAt: r.created_at, source: r.source, schoolId: r.school_id, schoolName: r.school_label || null, contactName: r.contact_name, mobile: r.mobile, email: r.email || '',
    studentName: properName(r.student_name || ''), classLabel: r.class_label || '', stream: r.stream || '', topAreas: r.top_areas || [], status: r.status, note: r.note || '', assignedTo: r.assigned_to, assignedName: r.assigned_name || null, hasAnswers: !!r.answers, hasAccount: !!r.user_id, loginEmail: r.login_email || '' });
  const leadRows = async (q, req) => {
    const args = [], w = [];
    if (isCouns(req)) { args.push(req.user.userId); w.push('l.assigned_to=$' + args.length); }
    if (q.source) { args.push(s(q.source, 10)); w.push('l.source=$' + args.length); }
    if (q.status) { args.push(s(q.status, 20)); w.push('l.status=$' + args.length); }
    if (q.schoolId) { args.push(Number(q.schoolId)); w.push('l.school_id=$' + args.length); }
    let rows = (await pool.query(`SELECT l.*, COALESCE(sc.name, l.school_name) AS school_label, lu.email AS login_email, u.full_name AS assigned_name FROM cd_leads l LEFT JOIN cd_schools sc ON sc.id = l.school_id LEFT JOIN users u ON u.id = l.assigned_to LEFT JOIN users lu ON lu.id = l.user_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY l.id DESC LIMIT 5000`, args)).rows;
    const t = s(q.q, 60).toLowerCase().trim();
    if (t) rows = rows.filter(r => [r.contact_name, r.mobile, r.email, r.student_name].some(x => String(x || '').toLowerCase().includes(t)));
    return rows;
  };
  router.get('/admin/leads', staff, wrap(async (req, res) => {
    const rows = await leadRows(req.query, req);
    const ids = rows.map(r => Number(r.id));
    const dm = new Map(ids.length ? (await pool.query('SELECT id, lead_id, status FROM cd_detailed WHERE lead_id IN (' + ids.map((_, i) => '$' + (i + 1)).join(',') + ')', ids)).rows.map(x => [String(x.lead_id), x]) : []);
    res.json({ total: rows.length, leads: rows.map(r => { const o = leadOut(r), d = dm.get(String(r.id)); return d ? { ...o, detailed: { id: d.id, status: d.status } } : o; }) });
  }));
  router.get('/admin/leads/:id', staff, wrap(async (req, res) => { // one lead with the answers, so staff can open the student's report
    const r = (await pool.query('SELECT * FROM cd_leads WHERE id=$1', [Number(req.params.id)])).rows[0];
    if (!r || (isCouns(req) && r.assigned_to !== req.user.userId)) return fail(res, 404, 'Not found');
    res.json({ lead: { id: String(r.id), studentName: properName(r.student_name || ''), classLabel: r.class_label || '', stream: r.stream || '', answers: r.answers || null } });
  }));
  router.get('/admin/leads.csv', staff, wrap(async (req, res) => {
    const rows = await leadRows(req.query, req);
    res.type('text/csv').attachment('career-leads.csv').send(toCsv(['Date', 'Source', 'School', 'Contact name', 'Mobile', 'Email', 'Student', 'Class', 'Stream', 'Status', 'Assigned to', 'Note', 'Top areas'],
      rows.map(r => [new Date(r.created_at).toISOString().slice(0, 10), r.source, r.school_label || '', r.contact_name, r.mobile, r.email || '', properName(r.student_name || ''), r.class_label || '', r.stream || '', r.status, r.assigned_name || '', r.note || '', (r.top_areas || []).map(a => a.name).join('; ')])));
  }));
  router.post('/admin/leads', staff, wrap(async (req, res) => { // staff add a lead from a call, event or walk-in
    const b = req.body || {}, name = s(b.contactName, 80).trim(), mobile = s(b.mobile, 10).replace(/\D/g, ''), email = s(b.email, 120).trim();
    if (name.length < 2) return fail(res, 400, 'Name is required.');
    if (s(b.studentName, 80).trim().length < 2) return fail(res, 400, "The student's name is required.");
    if (!MOBILE.test(mobile)) return fail(res, 400, 'Enter a valid 10-digit mobile number.');
    if (email && !EMAIL.test(email)) return fail(res, 400, 'That email address does not look right.');
    const r = await insertLead({ source: 'manual', schoolId: b.schoolId ? Number(b.schoolId) : null, contactName: name, mobile, email, studentName: properName(s(b.studentName, 80)), classLabel: s(b.classLabel, 20), assignedTo: isCouns(req) ? req.user.userId : null });
    if (b.note) await pool.query('UPDATE cd_leads SET note=$1 WHERE id=$2', [s(b.note, 500), r.rows[0].id]);
    res.json({ id: String(r.rows[0].id) });
  }));
  router.patch('/admin/leads/:id', staff, wrap(async (req, res) => {
    const id = Number(req.params.id), b = req.body || {}, cur = (await pool.query('SELECT * FROM cd_leads WHERE id=$1', [id])).rows[0];
    if (!cur || (isCouns(req) && cur.assigned_to !== req.user.userId)) return fail(res, 404, 'Not found');
    const status = b.status === undefined ? cur.status : s(b.status, 20); if (!LEAD_STATUS.includes(status)) return fail(res, 400, 'Unknown status.');
    let assigned = cur.assigned_to;
    if (b.assignedTo !== undefined) {
      if (isCouns(req)) return fail(res, 403, 'Only an admin can assign leads.');
      assigned = b.assignedTo || null;
      if (assigned && (!UUID.test(assigned) || !(await pool.query("SELECT id FROM users WHERE id=$1 AND role='counsellor' AND status='active'", [assigned])).rows[0])) return fail(res, 400, 'That counsellor is not available.');
    }
    await pool.query('UPDATE cd_leads SET status=$1, note=$2, assigned_to=$3, updated_at=CURRENT_TIMESTAMP WHERE id=$4', [status, b.note === undefined ? cur.note : s(b.note, 500), assigned, id]);
    res.json({ ok: true });
  }));
  router.delete('/admin/leads/:id', adminOnly, wrap(async (req, res) => { if (!(await needDeletePw(pool, req, res))) return; await pool.query('DELETE FROM cd_leads WHERE id=$1', [Number(req.params.id)]); res.json({ ok: true }); }));

  return router;
}
