// End-to-end test of the Learning Curve module on an in-memory Postgres, using the real routers + real JWT auth.
process.env.JWT_SECRET = 'test-secret'; process.env.NODE_ENV = 'test';
import express from 'express';
import assert from 'assert';
import fs from 'fs';
import zlib from 'zlib';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { newDb } from 'pg-mem';
import ExcelJS from 'exceljs';
import E from '../src/utils/careerEngine.js';
const { createCareerRouter } = await import('../src/routes/career.js');
const { pool: realPool } = await import('../src/config/database.js');
const settingsRouter = (await import('../src/routes/settings.js')).default;

const db = newDb(); const { Pool } = db.adapters.createPg(); const pool = new Pool();
const sql = fs.readFileSync(new URL('../src/migrations/schema.sql', import.meta.url), 'utf8');
await pool.query(`CREATE TABLE users (id uuid PRIMARY KEY, email text, full_name text, role text, status text DEFAULT 'active', password_hash text, client_type text, lead_number serial, lead_status text, assigned_to uuid, deleted_at timestamp, delete_reason text, has_registered boolean, phone_number text, display_title text, profile_photo text, created_at timestamp, updated_at timestamp, last_login timestamp)`);
await pool.query(`CREATE TABLE platform_settings (id int PRIMARY KEY, org_name text, logo_data text, logo_mime text, updated_by uuid, updated_at timestamp)`);
for (const tb of ['user_demographics', 'schools', 'school_teachers', 'assessments', 'reports', 'orders', 'consultation_requests', 'lead_activity']) await pool.query(`CREATE TABLE ${tb} (id uuid, user_id uuid, school_id uuid)`); // stubs of the app's existing tables (backup/restore touch them)
await pool.query(`INSERT INTO platform_settings (id, org_name) VALUES (1,'NavaSetu Initiatives')`);
for (const st of sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS cd_schools')).split(';').filter(x => x.trim())) await pool.query(st);
for (const q of ['cd_schools_id_seq', 'cd_submissions_id_seq', 'cd_leads_id_seq', 'users_lead_number_seq']) await pool.query(`CREATE SEQUENCE ${q}`); // pg-mem doesn't name serial sequences like Postgres does
const uid = () => crypto.randomUUID();
const admin = { id: uid() }, c1 = { id: uid() }, c2 = { id: uid() };
for (const [u, role, n] of [[admin, 'platform_admin', 'Boss'], [c1, 'counsellor', 'Asha'], [c2, 'counsellor', 'Ravi']]) await pool.query('INSERT INTO users (id,email,full_name,role) VALUES ($1,$2,$3,$4)', [u.id, n + '@x.in', n, role]);
await pool.query("INSERT INTO cd_settings (key,value) VALUES ('delete_pw_hash',$1)", [await bcrypt.hash('del-pass', 4)]);
const tok = (u, role) => 'Bearer ' + jwt.sign({ userId: u.id, email: 'x', role }, 'test-secret');
const TA = { 'Content-Type': 'application/json', Authorization: tok(admin, 'platform_admin') }, TC = { 'Content-Type': 'application/json', Authorization: tok(c1, 'counsellor') }, TC2 = { 'Content-Type': 'application/json', Authorization: tok(c2, 'counsellor') }, H = { 'Content-Type': 'application/json' };

// the real settings router (backup/restore) pointed at the same in-memory DB
realPool.query = pool.query.bind(pool); realPool.connect = () => pool.connect();
const app = express(); app.use(express.json({ limit: '10mb' })); app.use('/api/career', createCareerRouter(pool)); app.use('/api/settings', settingsRouter);
const srv = app.listen(0); const base = 'http://127.0.0.1:' + srv.address().port + '/api';
const call = async (m, p, b, h = H) => { const r = await fetch(base + p, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.clone().json().catch(() => ({})), r }; };
const ok = (c, m) => { assert(c, m); console.log('  ✓', m); };

// access control
ok((await call('GET', '/career/admin/schools')).s === 401, 'staff routes reject anonymous');
// school + consent gate
let r = await call('POST', '/career/admin/schools', { name: 'Test Public School', city: 'Wellington', code: 'tps1', headcount: { VIII: 300, IX: 300, X: 300, XI: 250, XII: 250 } }, TA);
let sid = r.j.school.id; ok(r.s === 200 && r.j.school.code === 'TPS1', 'school created, code upper-cased');
ok((await call('POST', '/career/admin/schools', { name: 'Nope School' }, TC)).s === 403, 'counsellor cannot create schools');
ok((await call('PATCH', '/career/admin/schools/' + sid, { isOpen: true }, TA)).s === 400, 'cannot open school without recorded consent');
ok((await call('GET', '/career/school/TPS1')).s === 403, 'student link closed before opening');
ok((await call('PATCH', '/career/admin/schools/' + sid, { consent: { by: 'Principal', note: 'circular 12' } }, TA)).s === 200, 'consent recorded');
ok((await call('PATCH', '/career/admin/schools/' + sid, { isOpen: true }, TA)).s === 200, 'school opened');
ok((await call('GET', '/career/school/tps1')).j.name === 'Test Public School', 'student link resolves (case-insensitive)');

// 2000 students
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mk = (cls, stream, mode) => { const b = E.bandOf(cls), a = {}; E.expectedIds(b, stream).forEach(id => { a[id] = id.startsWith('l_') ? 'VARK'[Math.floor(rnd() * 4)] : (mode === 'same' ? 2 : Math.floor(rnd() * 4)); }); return a; };
const classes = ['VIII', 'IX', 'X', 'XI', 'XII'], streams = ['PCM', 'PCB', 'PCMB', 'COMM', 'COM', 'ARTS'];
const jobs = []; for (let i = 0; i < 2000; i++) { const cls = classes[i % 5], sec = 'ABCD'[Math.floor(i / 5) % 4], roll = String(Math.floor(i / 20) + 1); jobs.push({ cls, sec, roll, name: 'Student ' + i, stream: ['XI', 'XII'].includes(cls) ? streams[i % 6] : '', mode: i % 97 === 0 ? 'same' : 'rnd' }); }
const t0 = Date.now(); const codes = []; let idx = 0, bad = 0;
await Promise.all(Array.from({ length: 25 }, async () => { while (idx < jobs.length) { const j = jobs[idx++], now = Date.now();
  const x = await call('POST', '/career/submit', { schoolCode: 'TPS1', name: j.name, classLabel: j.cls, section: j.sec, roll: j.roll, stream: j.stream, answers: mk(j.cls, j.stream, j.mode), startedAt: now - (j.mode === 'same' ? 60e3 : 700e3), submittedAt: now });
  if (x.s !== 200) { bad++; if (bad < 4) console.log('FAIL', x.s, x.j); } else codes.push({ ...j, code: x.j.resultCode }); } }));
console.log(`  submitted ${codes.length}/2000 in ${Date.now() - t0} ms`);
ok(bad === 0 && codes.length === 2000 && new Set(codes.map(c => c.code)).size === 2000, '2000 students accepted with unique result codes');
const j0 = codes[0];
ok((await call('POST', '/career/submit', { schoolCode: 'TPS1', name: 'Dup', classLabel: j0.cls, section: j0.sec, roll: j0.roll, stream: j0.stream, answers: mk(j0.cls, j0.stream) })).s === 409, 'duplicate class/section/roll rejected');
ok((await call('POST', '/career/submit', { schoolCode: 'TPS1', name: 'Bad', classLabel: 'X', section: 'Z', roll: '99', answers: { i_R1: 3 } })).s === 400, 'incomplete answers rejected');
ok((await call('POST', '/career/submit', { schoolCode: 'NOPE', name: 'Bad', classLabel: 'X', section: 'Z', roll: '99', answers: {} })).s === 403, 'unknown school rejected');
const c = codes[5];
r = await call('POST', '/career/result', { schoolCode: 'TPS1', roll: c.roll, resultCode: c.code }); ok(r.j.status === 'pending' && !r.j.answers, 'pending student gets no result');
ok((await call('POST', '/career/result', { schoolCode: 'TPS1', roll: c.roll, resultCode: 'ZZZZZZ' })).s === 404, 'wrong code rejected');

// review (counsellor allowed)
ok((await call('GET', '/career/admin/submissions?schoolId=' + sid, null, TC)).j.total === 2000, 'counsellor can list submissions');
const flagged = (await call('GET', '/career/admin/submissions?schoolId=' + sid + '&flagged=1', null, TA)).j.total; ok(flagged >= 20, 'quality flags raised (' + flagged + ')');
r = await call('POST', '/career/admin/approve', { schoolId: sid, clean: true }, TC); ok(r.j.updated === 2000 - flagged, 'approve-all-clean skips flagged');
const list = (await call('GET', '/career/admin/submissions?schoolId=' + sid + '&status=approved', null, TA)).j.submissions; const one = list[0];
const cOne = codes.find(x => x.cls === one.cls && x.sec === one.section && x.roll === one.roll);
r = await call('POST', '/career/result', { schoolCode: 'TPS1', roll: cOne.roll, resultCode: cOne.code }); ok(r.j.status === 'approved' && Object.keys(r.j.answers).length === 41, 'approved student gets answers back');
const stored = (await call('GET', '/career/admin/submissions/' + one.id, null, TA)).j.submission; ok(JSON.stringify(E.compute(r.j.answers, E.bandOf(r.j.classLabel), r.j.stream).theme) === JSON.stringify(stored.scores.theme), 'server scores match client engine');
const pend = (await call('GET', '/career/admin/submissions?schoolId=' + sid + '&status=pending', null, TA)).j.submissions;
ok((await call('POST', '/career/admin/hold', { ids: [pend[0].id] }, TC)).j.updated === 1, 'hold works'); ok((await call('POST', '/career/admin/approve', { ids: [pend[1].id] }, TC)).j.updated === 1, 'approve selected works');
ok((await call('DELETE', '/career/admin/submissions/' + pend[2].id, null, TC)).s === 403, 'counsellor cannot erase a student');

// report
const rep = (await call('GET', '/career/admin/report/' + sid, null, TC)).j.report; ok(rep.totals.submitted === 2000 && rep.totals.held === 1, 'report totals');
ok(!JSON.stringify(rep).includes('Student 1') && !JSON.stringify(rep).includes(codes[3].code), 'report has no names or codes');
const tiny = await call('POST', '/career/admin/schools', { name: 'Tiny School' }, TA); const tid = tiny.j.school.id;
await call('PATCH', '/career/admin/schools/' + tid, { consent: { by: 'P' }, isOpen: true }, TA);
for (let i = 0; i < 3; i++) await call('POST', '/career/submit', { schoolCode: tiny.j.school.code, name: 'T' + i, classLabel: 'IX', section: 'A', roll: String(i + 1), answers: mk('IX', ''), startedAt: Date.now() - 600e3, submittedAt: Date.now() });
const trep = (await call('GET', '/career/admin/report/' + tid, null, TA)).j.report; ok(trep.interests.overall === null && trep.classes.find(x => x.cls === 'IX').suppressed, 'groups under 5 are suppressed');
// logo into the Excel report via the app's existing platform_settings logo
const png = (w, h) => { const ch = (ty, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(ty, 4); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.slice(4, 8 + d.length)) >>> 0, 8 + d.length); return b; }; const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; const raw = Buffer.alloc((w * 3 + 1) * h, 120); for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]); };
await pool.query('UPDATE platform_settings SET logo_data=$1, logo_mime=$2 WHERE id=1', [png(120, 60).toString('base64'), 'image/png']);
let xr = await call('GET', '/career/admin/report/' + sid + '/xlsx', null, TC); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(await xr.r.arrayBuffer()));
ok(xr.s === 200 && wb.worksheets[0].getImages().length === 1, 'Excel report downloads with the app logo on it');
const csv = await (await call('GET', '/career/admin/codes.csv?schoolId=' + sid, null, TC)).r.text(); ok(csv.split('\r\n').length > 1000, 'result codes CSV');

// leads + counsellor scoping
r = await call('POST', '/career/lead', { studentName: 'Asha Rao', schoolName: 'Green Valley School', classLabel: 'IX', parentName: 'Parent One', parentPhone: '9876543210', consentAt: new Date().toISOString(), topAreas: [{ area: 'A', score: 80 }], answers: mk('IX', '', 'rand') }); ok(r.j.ok, 'public demo lead stored');
ok((await call('POST', '/career/lead', { classLabel: 'IX', parentName: 'Parent One', parentPhone: '9876543210', consentAt: new Date().toISOString() })).s === 400, 'demo lead without the student name rejected');
ok((await call('POST', '/career/lead', { studentName: 'Xavier', schoolName: 'Test School', parentPhone: '123' })).s === 400, 'lead without consent/valid phone rejected');
const sl = { schoolCode: 'TPS1', roll: cOne.roll, resultCode: cOne.code, contactName: 'Mr Sharma', mobile: '9811122233', email: 'p@x.in', consent: true };
ok((await call('POST', '/career/school-lead', sl)).j.ok && (await call('POST', '/career/school-lead', sl)).j.ok, 'school parent contact saved (twice, no duplicate)');
ok((await call('POST', '/career/school-lead', { ...sl, resultCode: 'ZZZZZZ' })).s === 404 && (await call('POST', '/career/school-lead', { ...sl, mobile: '12345' })).s === 400 && (await call('POST', '/career/school-lead', { ...sl, consent: false })).s === 400, 'school lead needs valid roll+code, mobile and consent');
let all = (await call('GET', '/career/admin/leads', null, TA)).j; ok(all.total === 2 && all.leads.some(l => l.source === 'school' && l.schoolName === 'Test Public School'), 'admin sees demo + school leads, no duplicate');
ok((await call('GET', '/career/admin/leads', null, TC)).j.total === 0, 'counsellor sees none until assigned');
const sch = all.leads.find(l => l.source === 'school');
ok((await call('PATCH', '/career/admin/leads/' + sch.id, { status: 'contacted' }, TC)).s === 404, 'counsellor cannot touch an unassigned lead');
ok((await call('PATCH', '/career/admin/leads/' + sch.id, { assignedTo: c1.id, status: 'contacted', note: 'called' }, TA)).s === 200, 'admin assigns lead to a counsellor');
ok((await call('PATCH', '/career/admin/leads/' + sch.id, { assignedTo: c2.id }, TC)).s === 403, 'counsellor cannot reassign a lead');
ok((await call('PATCH', '/career/admin/leads/' + sch.id, { assignedTo: 'not-a-uuid' }, TA)).s === 400, 'bad assignee rejected');
ok((await call('GET', '/career/admin/leads', null, TC)).j.total === 1 && (await call('GET', '/career/admin/leads', null, TC2)).j.total === 0, 'counsellor sees only their own leads');
ok((await call('PATCH', '/career/admin/leads/' + sch.id, { status: 'interested' }, TC2)).s === 404, "another counsellor cannot touch it");
ok((await call('PATCH', '/career/admin/leads/' + sch.id, { status: 'interested' }, TC)).s === 200 && (await call('PATCH', '/career/admin/leads/' + sch.id, { status: 'bogus' }, TC)).s === 400, 'counsellor updates status; bogus rejected');
r = await call('POST', '/career/admin/leads', { contactName: 'Walk In', studentName: 'Walk Kid', mobile: '9822233344', email: 'w@in.in', note: 'fair' }, TC); ok(r.j.id, 'counsellor adds a lead (auto-assigned to them)');
ok((await call('GET', '/career/admin/leads', null, TC)).j.total === 2, 'own manual lead visible');
ok((await call('POST', '/career/admin/leads', { contactName: 'W', mobile: '123' }, TC)).s === 400, 'manual lead validates');
ok((await call('POST', '/career/admin/leads', { contactName: 'Walk In', mobile: '9822233344' }, TC)).s === 400, 'manual lead needs the student name');
// student name + report view for staff
const demoLead = (await call('GET', '/career/admin/leads', null, TA)).j.leads.find(l => l.source === 'demo');
ok(demoLead.studentName === 'Asha Rao' && demoLead.schoolName === 'Green Valley School' && demoLead.hasAnswers === true, 'demo lead shows the student name and has answers');
const ld = (await call('GET', '/career/admin/leads/' + demoLead.id, null, TA)).j.lead; ok(ld.studentName === 'Asha Rao' && Object.keys(ld.answers).length === 41, 'admin opens the demo student report data');
ok((await call('GET', '/career/admin/leads/' + demoLead.id, null, TC)).s === 404, 'counsellor cannot open an unassigned lead report');
const schLead = (await call('GET', '/career/admin/leads', null, TA)).j.leads.find(l => l.source === 'school'); ok(schLead.hasAnswers && (await call('GET', '/career/admin/leads/' + schLead.id, null, TC)).s === 200, 'school lead carries the answers; assigned counsellor can open it');
const subs = (await call('GET', '/career/admin/submissions?schoolId=' + sid, null, TC)).j.submissions; ok(subs[0].resultCode && /^[A-Z2-9]{6}$/.test(subs[0].resultCode), 'staff see each student result code');
ok((await (await call('GET', '/career/admin/leads.csv?source=school', null, TC)).r.text()).includes('Mr Sharma'), 'leads CSV');
ok((await call('DELETE', '/career/admin/leads/' + r.j.id, null, TC)).s === 403 && (await call('DELETE', '/career/admin/leads/' + r.j.id, null, TA)).s === 403 && (await call('DELETE', '/career/admin/leads/' + r.j.id, null, { ...TA, 'x-delete-password': 'del-pass' })).s === 200, 'only admin deletes leads, and only with the delete password');

// backup + restore through the app's existing settings router
const bk = (await call('GET', '/settings/backup', null, TA)).j; ok(bk.data.careerDiscovery && bk.data.careerDiscovery.submissions.length === 2003 && bk.data.careerDiscovery.leads.length === 2, 'existing backup export now includes career data');
const victim = (await call('GET', '/career/admin/submissions?schoolId=' + sid + '&status=held', null, TA)).j.submissions[0];
await call('DELETE', '/career/admin/submissions/' + victim.id, null, TA);
const before = (await call('GET', '/career/admin/submissions?schoolId=' + sid, null, TA)).j.total;
const rs = await call('POST', '/settings/backup/restore', { confirm: 'RESTORE', data: JSON.parse(JSON.stringify(bk.data)) }, TA);
ok(rs.s === 200, 'existing restore accepts the backup' + (rs.s === 200 ? '' : ': ' + JSON.stringify(rs.j)));
ok((await call('GET', '/career/admin/submissions?schoolId=' + sid, null, TA)).j.total === before + 1, 'restore brings the erased student back, same school id');
ok((await call('POST', '/career/result', { schoolCode: 'TPS1', roll: cOne.roll, resultCode: cOne.code })).j.status === 'approved', 'result codes still work after restore');
ok((await call('GET', '/career/admin/leads', null, TC)).j.total === 1, 'lead assignment survives restore');
ok((await call('POST', '/career/admin/schools', { name: 'After Restore' }, TA)).s === 200 && (await call('POST', '/career/admin/leads', { contactName: 'After', studentName: 'After Kid', mobile: '9877700000' }, TA)).s === 200, 'new rows still insert after restore (sequences resynced)');
// delete
ok((await call('DELETE', '/career/admin/schools/' + tid, null, TA)).s === 403, 'school delete needs the delete password'); ok((await call('DELETE', '/career/admin/schools/' + tid, null, { ...TA, 'x-delete-password': 'del-pass' })).s === 200, 'school delete cascades');
// student account (login id + mobile, same protocol as the other two apps)
{
  const sid = crypto.randomUUID(), SH = { 'Content-Type': 'application/json', Authorization: tok({ id: sid }, 'individual') };
  const body = { studentName: 'Meera K', schoolName: 'Hill School', classLabel: 'IX', parentName: 'Mr K', parentPhone: '9811100011', consentAt: new Date().toISOString(), topAreas: [], answers: mk('IX', '', 'rand') };
  ok((await call('GET', '/career/me', null, H)).s === 401, 'student /me needs sign-in');
  ok((await call('GET', '/career/me', null, SH)).j.lead === null, 'new student has no saved result');
  ok((await call('POST', '/career/lead', body, SH)).j.ok, 'signed-in student result saved');
  ok((await call('POST', '/career/lead', { ...body, schoolName: 'Hill School 2' }, SH)).j.ok, 'saved again');
  const me = (await call('GET', '/career/me', null, SH)).j.lead;
  ok(me && me.studentName === 'Meera K' && me.schoolName === 'Hill School 2' && Object.keys(me.answers).length === 41, 'student gets own report back after login');
  const n = (await call('GET', '/career/admin/leads?q=Meera', null, TA)).j; ok(n.total === 1, 'resaving updates one lead, not a duplicate');
}
// student login by email or mobile + password, and staff password reset
{
  const sid = crypto.randomUUID();
  await pool.query("INSERT INTO users (id,email,full_name,role,status,password_hash,phone_number,has_registered) VALUES ($1,$2,$3,'individual','active',$4,$5,true)", [sid, 'kid@x.in', 'Login Kid', await bcrypt.hash('secret123', 10), '9822200033']);
  const SH = { 'Content-Type': 'application/json', Authorization: tok({ id: sid }, 'individual') };
  const pl = await call('POST', '/career/lead', { studentName: 'Login Kid', schoolName: 'Hill School', classLabel: 'X', parentName: 'Parent X', parentPhone: '9822200033', consentAt: new Date().toISOString(), topAreas: [], answers: mk('X', 'sci', 'rand') }, SH);
  ok((await call('POST', '/career/login', { id: 'KID@x.in', password: 'secret123' })).j.accessToken, 'student logs in with registered email');
  ok((await call('POST', '/career/login', { id: '98222 00033', password: 'secret123' })).j.accessToken, 'student logs in with registered mobile');
  ok((await call('POST', '/career/login', { id: '9822200033', password: 'wrong' })).s === 401, 'wrong password refused');
  const lid = (await call('GET', '/career/admin/leads?q=Login', null, TA)).j.leads[0];
  ok(lid.hasAccount && lid.loginEmail === 'kid@x.in', 'staff see the student login id');
  const rp = (await call('POST', '/career/admin/leads/' + lid.id + '/reset-password', {}, TA)).j;
  ok(rp.password && rp.password.length === 8, 'staff reset gives a new temporary password');
  ok((await call('POST', '/career/login', { id: 'kid@x.in', password: 'secret123' })).s === 401 && (await call('POST', '/career/login', { id: 'kid@x.in', password: rp.password })).j.accessToken, 'old password stops, new one works');
  ok((await call('POST', '/career/admin/leads/' + lid.id + '/reset-password', {}, TC2)).s === 404, 'unassigned counsellor cannot reset');
}
// counsellor profile (photo + title) shown on the assigned student's dashboard
{
  const sid = crypto.randomUUID(), SH = { 'Content-Type': 'application/json', Authorization: tok({ id: sid }, 'individual') };
  const body = { studentName: 'Photo Kid', schoolName: 'Hill School', classLabel: 'IX', parentName: 'Parent X', parentPhone: '9833300044', consentAt: new Date().toISOString(), topAreas: [], answers: mk('IX', '', 'rand') };
  await call('POST', '/career/lead', body, SH);
  ok((await call('GET', '/career/me', null, SH)).j.counsellor === null, 'unassigned student gets no counsellor (dashboard shows the default)');
  const lead = (await call('GET', '/career/admin/leads?q=Photo', null, TA)).j.leads[0];
  const staff = (await call('GET', '/career/admin/counsellor-profiles', null, TA)).j.staff; const cid = staff.find(x => x.role === 'counsellor').id;
  { // Toolbox search
    const q1 = (await call('GET', '/career/admin/toolbox/search?q=' + encodeURIComponent('NPAT dates 2027'), null, TC)).j;
    ok(q1.results.some(r => r.type === 'Guide' && /15 Feb 2027/.test(r.snippet)) && q1.results.some(r => r.type === 'Exam' && r.link), 'counsellor search finds the NPAT 2027 dates and the exam link');
    ok((await call('GET', '/career/admin/toolbox/search?q=marketing%20BBA', null, TC)).j.results.some(r => r.type === 'Career'), 'search finds careers');
    ok((await call('GET', '/career/admin/toolbox/search?q=x', null, TC)).j.results.length === 0, 'one letter returns nothing');
    ok((await call('GET', '/career/admin/toolbox/search?q=npat')).s === 401, 'students and visitors cannot search');
  }
  { // live check of official exam sites
    const W = await import('../src/utils/examWatch.js');
    let page = '<body>Apply by 15 Feb 2027</body>';
    const fk = async () => ({ status: 200, html: page });
    await W.runWatch(pool, fk);
    const r1 = (await call('GET', '/career/admin/exam-watch', null, TC)).j;
    ok(r1.rows.length >= 30 && r1.rows.every(r => r.reviewStatus === 'ok' && r.ok), 'first check records a baseline, nothing flagged');
    ok((await call('GET', '/career/exam-watch/public')).j.review.length === 0, 'students see no flags yet');
    page = '<body>Apply by 20 Feb 2027</body>';
    const r2 = await W.runWatch(pool, fk);
    ok(r2.changed >= 30, 'changed dates are detected');
    const pub = (await call('GET', '/career/exam-watch/public')).j;
    ok(pub.review.includes('npat') && !JSON.stringify(pub).includes('2027'), 'public list carries only exam ids');
    ok((await call('POST', '/career/admin/exam-watch/run', {}, TC)).s === 403, 'only an admin starts a check');
    ok((await call('POST', '/career/admin/exam-watch/npat/reviewed', {}, TC)).j.ok && !(await call('GET', '/career/exam-watch/public')).j.review.includes('npat'), 'staff confirm a reviewed exam');
    await W.runWatch(pool, async () => { throw new Error('down'); });
    ok((await call('GET', '/career/exam-watch/public')).j.unreachable.includes('cuet'), 'unreachable sites are listed');
    ok((await call('GET', '/career/admin/exam-watch', null, TA)).j.rows.find(r => r.id === 'cuet').dates.includes('feb 2027'), 'last known dates are kept when a site is down');
  }
  ok((await call('PUT', '/career/admin/counsellor-profiles/' + cid, { title: 'Senior Counsellor', photo: 'data:image/jpeg;base64,/9j/4AAQ' }, TA)).j.ok, 'admin sets counsellor title and photo');
  ok((await call('PUT', '/career/admin/counsellor-profiles/' + cid, { title: 'x', photo: 'javascript:alert(1)' }, TA)).s === 400, 'non-image photo refused');
  ok((await call('PUT', '/career/admin/counsellor-profiles/' + cid, { title: 'x' }, TC2)).s === 403, 'counsellor cannot edit profiles');
  await call('PATCH', '/career/admin/leads/' + lead.id, { assignedTo: cid }, TA);
  const me = (await call('GET', '/career/me', null, SH)).j;
  ok(me.counsellor && me.counsellor.title.length && me.counsellor.photo.startsWith('data:image/jpeg'), 'assigned student sees their counsellor name, title and photo');
  ok((await call('PUT', '/career/admin/counsellor-profiles/' + cid, { title: 'Senior Counsellor', phone: '+91 98765 43210' }, TA)).j.ok, 'admin sets counsellor mobile');
  ok((await call('PUT', '/career/admin/counsellor-profiles/' + cid, { phone: '12345' }, TA)).s === 400, 'bad mobile refused');
  ok((await call('GET', '/career/me', null, SH)).j.counsellor.phone === '9876543210', 'student sees their counsellor mobile (10 digits)');
  ok((await call('GET', '/career/admin/counsellor-profiles', null, TA)).j.staff.find(x => x.id === cid).phone === '9876543210', 'admin list shows the mobile');
  // a counsellor with no photo never borrows another person's photo
  const c2id = staff.find(x => x.role === 'counsellor' && x.id !== cid).id;
  await call('PATCH', '/career/admin/leads/' + lead.id, { assignedTo: c2id }, TA);
  const me2 = (await call('GET', '/career/me', null, SH)).j.counsellor;
  ok(me2.photo === '' && me2.phone === '' && me2.name !== 'Asha' || me2.photo === '', 'no photo set: no other counsellor photo is shown');
  ok(!JSON.stringify(me2).includes('data:image'), "another counsellor's photo is never shown");
}
// eduWatch updates
{
  ok((await call('POST', '/career/admin/updates', { category: 'Exam', title: 'Board exam date sheets announced', link: 'https://example.org/x' }, TA)).j.ok, 'admin posts an eduWatch update');
  ok((await call('POST', '/career/admin/updates', { title: 'ok' }, TA)).s === 400, 'too-short update refused');
  ok((await call('POST', '/career/admin/updates', { title: 'Scholarship open', link: 'javascript:1' }, TA)).s === 400, 'non-http link refused');
  ok((await call('POST', '/career/admin/updates', { title: 'Counsellor tries' }, TC2)).s === 403, 'counsellor cannot post updates');
  const ups = (await call('GET', '/career/updates')).j.updates; ok(ups.length === 1 && ups[0].category === 'Exam', 'students see the published update (no sign-in needed)');
}

// Career Library feed (stubbed network): cached, slimmed, used for the favourite path
{
  const realFetch = globalThis.fetch; let libCalls = 0;
  globalThis.fetch = async (u, o) => { if (String(u).includes('backend.php')) { libCalls++; return new Response(JSON.stringify({ isValid: true, careerData: { stats: { salary: { entry: '?3-6 LPA', median: '?7-12 LPA', senior: '?18-30 LPA+' }, jobGrowth: '+10-15%', demandLevel: 'High', topIndustries: ['Banking'] }, workNature: { description: 'Analytical work.', examples: ['Analyse data'] }, eligibility: ['10+2 with Maths'], pathways: [{ name: 'Academic', steps: [{ title: 'UG', description: 'BA Economics' }] }] } }), { status: 200 }); } return realFetch(u, o); };
  const L = await import('../src/utils/careerLibrary.js');
  const a = await L.getCareer(pool, 'econ'), b = await L.getCareer(pool, 'econ');
  ok(a && a.salary.entry === '3-6 LPA' && a.salary.senior === '18-30 LPA+' && a.pathways[0].steps[0].title === 'UG', 'library data fetched and cleaned (currency sign stripped)');
  ok(libCalls === 1 && b.growth === '+10-15%', 'second lookup comes from the cache, not the library');
  globalThis.fetch = realFetch;
}
// Detailed (paid) report layer: codes -> questionnaire -> counsellor approval -> premium dashboard
{
  const D = await import('../src/utils/detailed.js'), I = await import('../src/utils/detailedItems.js');
  const sid = crypto.randomUUID(), SH = { 'Content-Type': 'application/json', Authorization: tok({ id: sid }, 'individual') };
  await pool.query('INSERT INTO users (id,email,full_name,role) VALUES ($1,$2,$3,$4)', [sid, 'det@x.com', 'Detail Kid', 'individual']);
  await call('POST', '/career/lead', { studentName: 'Detail Kid', schoolName: 'Hill School', classLabel: 'XI', stream: 'PCM', parentName: 'Parent X', parentPhone: '9833300077', consentAt: new Date().toISOString(), topAreas: [], answers: mk('XI', 'PCM', 'rand') }, SH);
  const lead = (await call('GET', '/career/admin/leads?q=Detail', null, TA)).j.leads[0];
  ok((await call('GET', '/career/detailed/me', null, SH)).j.status === 'none', 'free student has no detailed report yet');
  ok((await call('POST', '/career/detailed/redeem', { code: 'NS-FAKE-CODE' }, SH)).s === 400, 'bad code refused');
  ok((await call('POST', '/career/admin/detailed/codes', { count: 2 }, SH)).s === 403, 'student cannot create codes');
  const mkc = await call('POST', '/career/admin/detailed/codes', { mode: 'unique', count: 3, classLabel: 'XI', section: 'A', schoolName: 'Hill School' }, TC);
  ok(mkc.s === 200 && mkc.j.codes.length === 3 && new Set(mkc.j.codes).size === 3, 'counsellor creates a batch of 3 unique codes');
  const sh = await call('POST', '/career/admin/detailed/codes', { mode: 'shared', maxUses: 2, classLabel: 'IX' }, TA);
  ok(sh.j.codes.length === 1 && sh.j.maxUses === 2, 'admin creates a shared section code with 2 uses');
  ok((await call('POST', '/career/code/check', { code: 'NS-NOPE-NOPE' })).s === 400 && (await call('POST', '/career/code/check', { code: mkc.j.codes[2] })).j.classLabel === 'XI', 'a code can be checked at registration without being used up');
  ok((await call('POST', '/career/detailed/redeem', { code: sh.j.codes[0] }, SH)).s === 400, 'code for a different class is refused');
  { // a client's code entered at registration: the lead is captured against it, Part A is answered afterwards
    const nid = crypto.randomUUID(), NH = { 'Content-Type': 'application/json', Authorization: tok({ id: nid }, 'individual') };
    await pool.query('INSERT INTO users (id,email,full_name,role) VALUES ($1,$2,$3,$4)', [nid, 'nofree@x.com', 'No Free', 'individual']);
    const one = (await call('POST', '/career/admin/detailed/codes', { mode: 'unique', count: 1, classLabel: 'XI', planKey: 'CC-EXPLORE', note: 'For Mr Sharma · 9811100099' }, TA)).j.codes[0];
    await call('POST', '/career/lead', { studentName: 'No Free', schoolName: 'Hill School', classLabel: 'XI', stream: '', parentName: 'Parent Q', parentPhone: '9833300078', consentAt: new Date().toISOString(), topAreas: [], answers: null }, NH);
    ok((await call('POST', '/career/detailed/redeem', { code: one }, NH)).j.status === 'draft', 'code used at registration opens the paid path before any answers exist');
    let nm = (await call('GET', '/career/detailed/me', null, NH)).j;
    ok(nm.status === 'draft' && nm.freeDone === false && !nm.items && (await call('POST', '/career/detailed/submit', { answers: {} }, NH)).s === 400, 'Part A must be answered before Part B opens');
    ok((await call('PUT', '/career/free', { answers: mk('XI', 'PCM', 'rand'), stream: 'PCM' }, NH)).j.ok, 'free answers saved for the paid student');
    nm = (await call('GET', '/career/detailed/me', null, NH)).j; ok(nm.freeDone === true && nm.stream === 'PCM' && nm.items && nm.items.int.length === 30, 'Part B opens with the chosen subject combination');
    const nl = (await call('GET', '/career/admin/leads?q=No%20Free', null, TA)).j.leads[0]; ok(nl && nl.note.includes(one) && nl.detailed, 'the lead carries the code that was used');
    ok((await call('GET', '/career/admin/detailed/codes', null, TA)).j.codes.find(c => c.code === one).usedBy === 'No Free', 'staff see who used each code');
    // plan on the code -> deliverables + counselling journey on the student's dashboard
    ok((await call('POST', '/career/admin/detailed/codes', { classLabel: 'XI', planKey: 'FB-EXPLORE' }, TA)).s === 400 && (await call('POST', '/career/admin/detailed/codes', { planKey: 'NOPE' }, TA)).s === 400, 'a plan must exist and match the class');
    ok((await call('GET', '/career/admin/detailed/plans/list?cls=IX', null, TA)).j.plans.map(p => p.key).join() === 'FB-DISCOVER,FB-EXPLORE,FB-NAVIGATE' && (await call('GET', '/career/admin/detailed/plans/list?cls=XII', null, TA)).j.plans.length === 3, 'plan dropdown is filtered by class');
    ok((await call('GET', '/career/admin/detailed/codes', null, TA)).j.codes.find(c => c.code === one).plan === 'Career Compass · Explore', 'codes list shows the plan');
    nm = (await call('GET', '/career/detailed/me', null, NH)).j;
    ok(nm.plan && nm.plan.key === 'CC-EXPLORE' && nm.plan.level === 'Explore' && nm.plan.months === 12 && nm.plan.journey.map(j => j.key).join() === 'assess,report,s1,f1' && nm.plan.journey.every(j => j.status === 'pending'), 'the plan on the code reaches the student, journey all pending before submission');
    const drow = (await pool.query('SELECT d.id FROM cd_detailed d JOIN cd_leads l ON l.id=d.lead_id WHERE l.student_name=$1', ['No Free'])).rows[0].id;
    await pool.query("UPDATE cd_detailed SET status='approved', reviewed_at=CURRENT_TIMESTAMP WHERE id=$1", [drow]);
    nm = (await call('GET', '/career/detailed/me', null, NH)).j;
    ok(nm.plan.journey.slice(0, 2).every(j => j.status === 'done') && nm.plan.journey[2].status === 'pending' && /^\d{4}-\d\d-\d\d$/.test(nm.plan.validUntil) && nm.plan.deliverables.find(x => /60-minute expert career interpretation/.test(x.text)).status === 'pending' && nm.plan.deliverables.find(x => /dashboard access, 12 months/.test(x.text)).status === 'done', 'assessment and report tick themselves once released; sessions wait for the counsellor');
    ok((await call('POST', '/career/admin/detailed/' + drow + '/stage', { key: 's1', status: 'scheduled', at: '2027-01-05', slot: '5:00 pm - 6:00 pm' }, TA)).j.journey[2].status === 'scheduled' && (await call('POST', '/career/admin/detailed/' + drow + '/stage', { key: 'assess', status: 'done' }, TA)).s === 400 && (await call('POST', '/career/admin/detailed/' + drow + '/stage', { key: 's2', status: 'done' }, TA)).s === 400 && (await call('POST', '/career/admin/detailed/' + drow + '/stage', { key: 's1', status: 'done' }, H)).s === 401, 'counsellor can schedule a session; automatic stages and stages outside the plan are refused');
    { // slot confirmation, student view, and the two-reschedule limit
      const S1 = b => call('POST', '/career/admin/detailed/' + drow + '/stage', { key: 's1', ...b }, TA);
      await S1({ status: 'scheduled', at: '2027-01-05', slot: '5:00 pm - 6:00 pm' });
      ok((await S1({ status: 'scheduled', at: '2027-01-06' })).s === 400, 'a session cannot be confirmed without a time slot');
      let j = (await call('GET', '/career/detailed/me', null, NH)).j.plan.journey[2]; ok(j.status === 'scheduled' && j.slot === '5:00 pm - 6:00 pm' && j.resched === 0, 'student sees the confirmed date, slot and reschedules used');
      ok((await S1({ status: 'scheduled', at: '2027-01-09', slot: '10:00 am - 11:00 am', reschedule: true })).j.journey[2].resched === 1, 'first reschedule counted');
      ok((await S1({ status: 'scheduled', at: '2027-01-10', slot: '10:00 am - 11:00 am', reschedule: true })).j.journey[2].resched === 2, 'second reschedule counted');
      ok((await S1({ status: 'scheduled', at: '2027-01-11', slot: '10:00 am - 11:00 am', reschedule: true })).s === 400, 'a third reschedule is refused');
      ok((await S1({ status: 'scheduled', at: '2027-01-12', slot: '10:00 am - 11:00 am' })).s === 400, 'a confirmed session is locked until a reschedule is ticked');
      const DV = b => call('POST', '/career/admin/detailed/' + drow + '/deliverable', b, TA);
      const dl0 = (await call('GET', '/career/detailed/me', null, NH)).j.plan.deliverables, iExp = dl0.findIndex(x => /60-minute expert career interpretation/.test(x.text));
      ok((await DV({ i: iExp, status: 'scheduled' })).s === 400 && (await DV({ i: 999, status: 'done' })).s === 400, 'deliverable needs a date to be scheduled, and must exist');
      ok((await DV({ i: iExp, status: 'done', at: '2027-01-10' })).j.ok, 'counsellor marks one deliverable done');
      const dl1 = (await call('GET', '/career/detailed/me', null, NH)).j.plan.deliverables; ok(dl1[iExp].status === 'done' && dl1[iExp].at === '2027-01-10' && dl1[iExp + 1].status === dl1[iExp + 1].status, 'student sees that deliverable done with its date');
      await DV({ i: iExp, status: 'pending' });
      j = (await call('GET', '/career/detailed/me', null, NH)).j.plan.journey[2]; ok(j.at === '2027-01-10' && j.resched === 2, 'student view shows the latest slot and that the limit is reached');
    }
    await call('POST', '/career/admin/detailed/' + drow + '/stage', { key: 's1', status: 'done', at: '2027-01-05' }, TA);
    nm = (await call('GET', '/career/detailed/me', null, NH)).j;
    ok(nm.plan.journey[2].status === 'done' && nm.plan.journey[2].at === '2027-01-05' && nm.plan.deliverables.filter(x => x.status === 'done').length === 10, 'a marked session shows as done with its date, and its deliverables tick');
    // counsellor photo: never borrowed from another person. No assigned counsellor: none (the dashboard shows the NavaSetu team and logo)
    await pool.query("UPDATE users SET profile_photo='data:image/png;base64,AAAA', display_title='Dr Test' WHERE id=$1", [admin.id]);
    await pool.query("UPDATE cd_leads SET assigned_to=NULL WHERE student_name='No Free'");
    ok((await call('GET', '/career/detailed/me', null, NH)).j.counsellor === null && (await call('GET', '/career/me', null, NH)).j.counsellor === null, 'a student with no assigned counsellor gets no counsellor photo (logo shown instead)');
    // EduWatch edition: admin sets it, every signed-in or anonymous student can read it; Drive links become direct downloads
    ok((await call('POST', '/career/admin/eduwatch/edition', { title: 'x', link: 'https://example.com/a.pdf' }, TC)).s === 403 && (await call('POST', '/career/admin/eduwatch/edition', { link: 'http://x.in/a.pdf' }, TA)).s === 400, 'only an administrator can set the EduWatch edition, and only an https link');
    const ew = (await call('POST', '/career/admin/eduwatch/edition', { title: 'EduWatch January', link: 'https://drive.google.com/file/d/ABC_123-x/view?usp=sharing', channel: 'https://whatsapp.com/channel/xyz' }, TA)).j;
    ok(ew.link === 'https://drive.google.com/uc?export=download&id=ABC_123-x' && (await call('GET', '/career/eduwatch/edition')).j.title === 'EduWatch January' && (await call('GET', '/career/detailed/me', null, NH)).j.eduwatch.channel === 'https://whatsapp.com/channel/xyz', 'EduWatch edition is public and Drive links download directly');
  }
  { // school links are paid: register -> Part A -> Part B -> counsellor approves by hand
    const sj = (b) => call('POST', '/career/school-join', { schoolCode: 'TPS1', name: 'School Kid', classLabel: 'IX', section: 'a', roll: '77', password: 'secret1', consent: true, ...b });
    ok((await sj({ consent: false })).s === 400 && (await sj({ password: 'abc' })).s === 400, 'school registration needs consent and a password');
    const jn = await sj({}); ok(jn.s === 200 && jn.j.accessToken, 'student registers through the school link');
    ok((await sj({})).s === 409, 'same class, section and roll cannot register twice');
    ok((await call('POST', '/career/school-login', { schoolCode: 'TPS1', classLabel: 'IX', section: 'A', roll: '77', password: 'wrong' })).s === 401, 'wrong school password refused');
    { const crypto2 = (await import('crypto')).default, uid2 = (await pool.query("SELECT id FROM users WHERE email LIKE '%77%' AND role='individual' ORDER BY created_at DESC LIMIT 1")).rows[0];
      const mkc = async (raw, days) => pool.query("INSERT INTO password_resets (user_id, code_hash, expires_at) VALUES ($1,$2,CURRENT_TIMESTAMP + ($3 || ' days')::interval)", [uid2.id, crypto2.createHash('sha256').update(raw).digest('hex'), String(days)]);
      await mkc('ABCD2345', 3); await mkc('EXPIRED9', -1);
      ok((await call('POST', '/career/reset-password', { id: '77', code: 'WRONG123', password: 'newpass1' })).s === 400 && (await call('POST', '/career/reset-password', { id: '77', code: 'EXPIRED9', password: 'newpass1' })).s === 400, 'wrong or expired reset codes are refused');
      ok((await call('POST', '/career/reset-password', { code: 'ABCD-2345', password: 'newpass1' })).s === 400, 'the student must also give their email, mobile or roll number');
      ok((await call('POST', '/career/reset-password', { id: '78', code: 'ABCD-2345', password: 'newpass1' })).s === 400, 'a code does not work with someone else\'s roll number');
      ok((await call('POST', '/career/reset-password', { id: '77', code: 'ABCD-2345', password: 'abc' })).s === 400, 'new password must be at least 6 characters');
      ok((await call('POST', '/career/reset-password', { id: '77', code: 'abcd-2345', password: 'newpass1' })).j.ok, 'student sets a new password with roll number and code');
      ok((await call('POST', '/career/reset-password', { id: '77', code: 'ABCD2345', password: 'again123' })).s === 400, 'a reset code works only once');
      ok((await call('POST', '/career/school-login', { schoolCode: 'TPS1', classLabel: 'IX', section: 'A', roll: '77', password: 'secret1' })).s === 401 && (await call('POST', '/career/school-login', { schoolCode: 'TPS1', classLabel: 'IX', section: 'A', roll: '77', password: 'newpass1' })).j.accessToken, 'old password stops working, new one logs in');
      // a lead whose login is missing: the code creates the login, matched by mobile, and links the existing lead
      const lr = (await pool.query("INSERT INTO cd_leads (source,student_name,class_label,contact_name,mobile,user_id) VALUES ('demo','Orphan Kid','IX','Parent','9811100099',$1) RETURNING id", [crypto2.randomUUID()])).rows[0].id;
      await pool.query("INSERT INTO password_resets (lead_id, code_hash, expires_at) VALUES ($1,$2,CURRENT_TIMESTAMP + interval '3 days')", [lr, crypto2.createHash('sha256').update('NEWL0G1N').digest('hex')]);
      ok((await call('POST', '/career/reset-password', { id: '9000000000', code: 'NEWL0G1N', password: 'orphan12' })).s === 400, 'a login set-up code needs the mobile number on the lead');
      const oc = await call('POST', '/career/reset-password', { id: '98111 00099', code: 'NEWL0G1N', password: 'orphan12' }); ok(oc.j.ok && oc.j.created, 'a code creates the missing login');
      const ol = await call('POST', '/career/login', { id: '9811100099', password: 'orphan12' }); ok(ol.j.accessToken, 'the student logs in with the mobile number');
      ok((await pool.query('SELECT count(*)::int n FROM users u JOIN cd_leads l ON l.user_id=u.id WHERE l.id=$1', [lr])).rows[0].n === 1, 'the lead is linked to the new login');
      await pool.query("UPDATE users SET password_hash=$2 WHERE id=$1", [uid2.id, await (await import('bcryptjs')).default.hash('secret1', 4)]); }
    const lg = await call('POST', '/career/school-login', { schoolCode: 'TPS1', classLabel: 'IX', section: 'A', roll: '77', password: 'secret1' }); ok(lg.j.accessToken, 'student logs in again with class, section, roll and password');
    const KH = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lg.j.accessToken };
    let me2 = (await call('GET', '/career/me', null, KH)).j; ok(me2.detailed === 'draft' && me2.freeDone === false && me2.source === 'school', 'school student is on the paid path from the start');
    ok((await call('PUT', '/career/free', { answers: mk('IX', '', 'rand') }, KH)).j.ok, 'school student saves the free questions');
    const dm = (await call('GET', '/career/detailed/me', null, KH)).j, it = dm.items, B = {};
    it.plan.forEach(([id]) => B['p_' + id] = 4); it.big.forEach(x => B['b_' + x[0]] = 2 + (x[0].charCodeAt(1) % 3)); it.int.forEach(x => B['i_' + x[0]] = 1 + (x[0].charCodeAt(1) % 5));
    it.mot.forEach(m => m.qs.forEach((_, k) => B['m_' + m.id + k] = 3 + (k % 2))); it.learn.forEach((x, i) => B['l_' + x.id] = 'VARK'[i % 4]); it.ablSelf.forEach((x, i) => B['a_' + x[0]] = 2 + (i % 3));
    it.subj.forEach(([id], i) => B['u_' + id] = 2 + (i % 4)); it.ablObj.forEach(x => B['o_' + x.id] = I.ABL_OBJ.find(q => q.id === x.id).k);
    const sb = await call('POST', '/career/detailed/submit', { answers: B, durationSec: 2400 }, KH);
    ok(sb.j.status === 'submitted', 'school student always waits for the counsellor, even with clean answers');
    ok((await call('GET', '/career/detailed/me', null, KH)).j.result === undefined, 'no report before approval');
    const qd = (await call('GET', '/career/admin/detailed?status=submitted', null, TA)).j.items.find(x => x.student === 'School Kid');
    ok(qd && qd.school, 'it appears in the counsellor queue with the school name');
    ok((await call('POST', '/career/admin/detailed/' + qd.id + '/review', { action: 'approve', note: 'ok' }, TA)).j.ok, 'counsellor approves');
    ok((await call('GET', '/career/me', null, KH)).j.detailed === 'approved', 'after approval the student goes to the premium dashboard');
  }
  ok((await call('POST', '/career/detailed/redeem', { code: mkc.j.codes[0].toLowerCase() }, SH)).j.status === 'draft', 'redeem returns draft');
  ok((await call('GET', '/career/detailed/me', null, SH)).j.status === 'draft', 'valid code (any case) opens the questionnaire');
  let me = (await call('GET', '/career/detailed/me', null, SH)).j;
  ok(me.status === 'draft' && me.band === '1112' && me.stream === 'PCM' && !JSON.stringify(me.items).includes('"k"'), 'questionnaire served without answer keys');
  const it = me.items, A = {};
  it.plan.forEach(([id]) => A['p_' + id] = 4); it.big.forEach(x => A['b_' + x[0]] = 4); it.int.forEach(x => A['i_' + x[0]] = x[1] === 'I' ? 5 : 2);
  it.mot.forEach(m => m.qs.forEach((_, k) => A['m_' + m.id + k] = 4)); it.learn.forEach(x => A['l_' + x.id] = 'K'); it.ablSelf.forEach(x => A['a_' + x[0]] = 4);
  it.subj.forEach(([id]) => A['u_' + id] = 4); it.ablObj.forEach(x => A['o_' + x.id] = 0);
  { const B = { ...A }; delete B['i_r5']; ok((await call('POST', '/career/detailed/submit', { answers: B }, SH)).s === 400, 'submit refused while answers are missing'); }
  A['o_on1'] = 0; it.ablObj.forEach(x => A['o_' + x.id] = I.ABL_OBJ.find(q => q.id === x.id).k);
  ok((await call('PUT', '/career/detailed/draft', { answers: A }, SH)).j.ok, 'progress saves as a draft');
  ok((await call('POST', '/career/detailed/submit', { answers: A, durationSec: 30 }, SH)).j.status === 'submitted', 'complete answers submit to the counsellor');
  ok((await call('GET', '/career/detailed/me', null, SH)).j.result === undefined, 'student cannot see the report before approval');
  const q = (await call('GET', '/career/admin/detailed?status=submitted', null, TA)).j.items;
  ok(q.length === 1 && q[0].flags.length >= 1, 'report is in the approval queue with quality flags (fast completion)');
  const did = q[0].id;
  const lr = (await call('GET', '/career/admin/leads?q=Detail', null, TA)).j.leads[0];
  ok(lr.detailed && lr.detailed.id === did, 'leads page shows the detailed report for the student');
  const full = (await call('GET', '/career/admin/detailed/' + did, null, TA)).j;
  ok(full.result && full.result.paths.length >= 25 && full.result.top4.length === 4, 'staff can open the full report before approval');
  ok((await call('GET', '/career/admin/detailed/' + did, null, TC2)).s === 404, 'unassigned counsellor cannot open it');
  ok((await call('POST', '/career/admin/detailed/' + did + '/review', { action: 'return' }, TA)).s === 400, 'returning needs a note');
  ok((await call('POST', '/career/admin/detailed/' + did + '/review', { action: 'return', note: 'Please redo the quick checks carefully' }, TA)).j.ok, 'counsellor returns the report');
  me = (await call('GET', '/career/detailed/me', null, SH)).j; ok(me.status === 'returned' && me.note.includes('quick checks') && me.items, 'student sees the note and can edit again');
  ok((await call('POST', '/career/detailed/submit', { answers: A, durationSec: 1500 }, SH)).j.status === 'submitted', 'even clean answers wait for counsellor review - nothing opens automatically');
  { me = (await call('GET', '/career/detailed/me', null, SH)).j; ok(me.status === 'submitted' && !me.result, 'the student gets no report while it is under review');
    const aq = (await call('GET', '/career/admin/detailed?status=submitted', null, TA)).j.items; ok(aq.filter(x => x.student === 'Detail Kid').length === 1, 'submitted report appears in Reports to review');
    const lq = (await pool.query('SELECT status FROM cd_leads WHERE id=(SELECT lead_id FROM cd_detailed WHERE id=$1)', [did])).rows[0]; ok(lq.status === 'assessment_filled', 'lead status becomes Assessment filled for the counsellor'); }
  { const fr = (await call('GET', '/career/admin/detailed/' + did, null, TA)).j.result, lsum = Object.values(fr.learning).reduce((a, b) => a + b, 0);
    ok(lsum >= 98 && lsum <= 102 && fr.interests.I > fr.interests.R, 'free (Part A) and extra (Part B) answers are combined: learning shares add up, strong theme leads'); }
  ok((await call('POST', '/career/admin/detailed/' + did + '/review', { action: 'approve', favourite: 'psy', note: 'Well done' }, TA)).j.ok, 'counsellor approves with a favourite path');
  me = (await call('GET', '/career/detailed/me', null, SH)).j;
  ok(me.status === 'approved' && me.result && me.favourite === 'psy', 'approved report is released to the student');
  { const lq = (await pool.query('SELECT status FROM cd_leads WHERE id=(SELECT lead_id FROM cd_detailed WHERE id=$1)', [did])).rows[0]; ok(lq.status === 'plan_taken', 'approving clears the Assessment filled prompt'); }
  ok((await call('GET', '/career/me', null, SH)).j.detailed === 'approved', '/me flags approved so login goes straight to the premium dashboard');
  ok((await call('POST', '/career/detailed/redeem', { code: mkc.j.codes[1] }, SH)).j.status === 'approved', 'a second code cannot create a second report');
  const used = (await call('GET', '/career/admin/detailed/codes', null, TA)).j.codes.filter(c => c.uses === 1 && mkc.j.codes.includes(c.code));
  ok(used.filter(c => mkc.j.codes.includes(c.code)).length === 1, 'used code is marked used');
  ok((await call('PATCH', '/career/admin/detailed/codes/' + used[0].id, { status: 'revoked' }, TA)).j.ok, 'a code can be revoked');
  // scoring sanity: 8-10 band
  const it8 = D.itemsFor('810', ''); ok(it8.int.length === 18 && it8.ablObj.length === 21 && it8.subj.length === 8, 'Class VIII-X gets the age-appropriate shorter item set'); ok(D.itemsFor('1112', 'PCM').int.length === 30 && it8.learn.length === 8, 'Part B asks only what the free questionnaire did not');
}

{ // streams: matched questions, closed careers hidden, Class VIII-X stream guidance
  const D3 = await import('../src/utils/detailed.js'), I3 = await import('../src/utils/detailedItems.js');
  const build = (band, stream, fn) => { const it = D3.itemsFor(band, stream), B = {};
    it.plan.forEach(([id]) => B['p_' + id] = 4); it.big.forEach(x => B['b_' + x[0]] = 2 + (x[0].charCodeAt(1) % 3)); it.int.forEach(x => B['i_' + x[0]] = 1 + (x[0].charCodeAt(1) % 5));
    it.mot.forEach(m => m.qs.forEach((_, k) => B['m_' + m.id + k] = 3 + (k % 2))); it.learn.forEach((x, i) => B['l_' + x.id] = 'VARK'[i % 4]); it.ablSelf.forEach((x, i) => B['a_' + x[0]] = 2 + (i % 3));
    it.subj.forEach(([id], i) => B['u_' + id] = 2 + (i % 4)); it.ablObj.forEach(x => B['o_' + x.id] = I3.ABL_OBJ.find(q => q.id === x.id).k);
    const free = {}; E.INTEREST.forEach(([id]) => free['i_' + id] = 2); Object.keys(D3.FREE_MOT).forEach(k => free['m_' + k] = 2); Object.keys(D3.FREE_STR).forEach(k => free['s_' + k] = 2); ['L1','L2','L3','L4'].forEach(k => free['l_' + k] = 'V');
    return { it, B: { ...D3.fromFree(free), ...B } }; };
  const ids = (b, s) => D3.itemsFor(b, s).ablObj.map(x => x.id);
  ok(ids('1112', 'COM').includes('on6') && !ids('1112', 'COM').includes('on8') && !ids('1112', 'COM').includes('on4') && ids('1112', 'COM').includes('os1'), 'Commerce without Maths: business numeracy, no heavy maths; spatial kept because design is open to them');
  ok(ids('1112', 'COMM').includes('on8') && ids('1112', 'COMM').includes('on4'), 'Commerce with Maths keeps the harder numeracy items');
  ok(ids('1112', 'PCM').includes('on9') && ids('1112', 'PCM').includes('om2') && !ids('1112', 'PCM').includes('on6'), 'PCM gets maths and mechanics checks, not commerce ones');
  ok(ids('1112', 'ARTS').includes('ov7') && ids('1112', 'ARTS').includes('ol7') && !ids('1112', 'ARTS').includes('om2'), 'Humanities gets language and reasoning checks');
  ok(ids('1112', 'PCB').includes('ol8') && ids('1112', 'PCB').includes('os1'), 'PCB gets science-reasoning checks and keeps spatial (design is open to PCB)');
  { const D4 = D3, P = (await import('../src/utils/detailedPaths.js')).PATHS, op = { PCM: s => ['PCM','PCMB'].includes(s), PCB: s => ['PCB','PCMB'].includes(s) };
    const closedBy = s => P.filter(p => p.need === 'PCB' ? !['PCB','PCMB'].includes(s) : p.need === 'PCM' ? !['PCM','PCMB'].includes(s) : p.need === 'M' ? !['PCM','PCMB','COMM'].includes(s) : p.need === 'PCMorB' ? !['PCM','PCB','PCMB'].includes(s) : false).map(p => p.id);
    ok(closedBy('PCM').join() === 'doc,allied,dent,nursing,ayush,vet', 'PCM closes only the Biology-based medical paths'); ok(['law','ca','bank','mgmt','journ','civils','design','psy'].every(id => !closedBy('PCB').includes(id)), 'PCB keeps every commerce and humanities career');
    ok(['law','ca','bank','mgmt','journ','civils','design','swe','mech','bio'].every(id => !closedBy('PCM').includes(id)), 'PCM keeps commerce, humanities, engineering and life-science careers'); }
  { const G = {}; new Function('window', fs.readFileSync(new URL('../public/exam-guide.js', import.meta.url), 'utf8').replace("typeof window !== 'undefined' ? window : globalThis", 'window'))(G);
    const X = G.NSEXAMS, P = (await import('../src/utils/detailedPaths.js')).PATHS, pid = new Set(P.map(p => p.id));
    const closedBy = s => P.filter(p => p.need === 'PCB' ? !['PCB','PCMB'].includes(s) : p.need === 'PCM' ? !['PCM','PCMB'].includes(s) : p.need === 'M' ? !['PCM','PCMB','COMM'].includes(s) : p.need === 'PCMorB' ? !['PCM','PCB','PCMB'].includes(s) : false).map(p => p.id);
    ok(X.all.length >= 25 && X.all.every(x => x.c.every(c => pid.has(c)) && x.u.startsWith('https://') && x.w && x.t), 'exam guide: every exam links to real careers and an official website');
    ok(X.forStream('COM').every(x => x.el === 'ANY') && X.forStream('COM').some(x => x.id === 'ipmi') && !X.forStream('COM').some(x => x.id === 'neet' || x.id === 'jeem'), 'Commerce students see only the all-stream exams (IPMAT, CLAT, CA...), not NEET or JEE');
    ok(X.forStream('PCB').some(x => x.id === 'neet') && X.forStream('PCB').some(x => x.id === 'clat') && !X.forStream('PCB').some(x => x.id === 'jeem'), 'PCB: NEET plus every all-stream exam, no JEE');
    ok(X.forStream('PCM').some(x => x.id === 'jeem') && !X.forStream('PCM').some(x => x.id === 'neet') && X.forStream('PCM', 'law').some(x => x.id === 'clat'), 'PCM: JEE plus all-stream exams, no NEET');
    ok(closedBy('COMM').includes('archi') && !closedBy('PCM').includes('archi'), 'Architecture needs PCM (not just Maths)'); }
  ok(ids('810', '').length === 21, 'Class VIII-X item set (12 original plus 9 new organising, people, leading and mechanical checks)');
  for (const s of ['PCM', 'PCB', 'PCMB', 'COMM', 'COM', 'ARTS']) {
    const { it, B } = build('1112', s), res = D3.score('1112', s, B, { durationSec: 2400 });
    ok(!D3.missing('1112', s, B), s + ': the stream question set is complete and valid');
    const vis = D3.visible(res);
    ok(vis.paths.every(p => p.scenario !== 'Not open') && vis.paths.length + vis.closedCount === res.paths.length, s + ': closed careers removed from what the student sees');
    if (s === 'COM') ok(!vis.paths.some(p => ['doc', 'mech', 'dent', 'bio', 'ds'].includes(p.id)) && vis.closedCount > 5, 'Commerce without Maths loses Medicine, Engineering, Dentistry, Biotech and Data Science');
    if (s === 'COMM') ok(vis.paths.some(p => p.id === 'ds') && !vis.paths.some(p => p.id === 'doc'), 'Commerce with Maths keeps Data Science, still loses Medicine');
    if (s === 'ARTS') ok(vis.paths.some(p => p.id === 'law') && !vis.paths.some(p => p.id === 'mech'), 'Humanities keeps Law, loses Engineering');
  }
  { const { B } = build('810', '', 0), r = D3.score('810', '', B, { durationSec: 2400 });
    ok(D3.visible(r).paths.length === r.paths.length && r.paths.every(p => p.scenario !== 'Not open'), 'Class VIII-X: every career shown (stream not chosen yet)');
    const sa = r.streamAdvice, nm = sa.map(s => s.stream);
    ok(sa.length === 5 && nm.includes('Commerce with Maths') && nm.includes('Commerce without Maths'), 'Class VIII-X: Commerce is offered as two separate streams');
    const cm = sa.find(s => s.stream === 'Commerce with Maths'), cn = sa.find(s => s.stream === 'Commerce without Maths');
    ok(cn.openCount < cm.openCount && cn.closedNames.length > cm.closedNames.length && cn.closedNames.includes('Medicine & Surgery (Doctor)'), 'Class VIII-X: shows how many careers each stream keeps open and which it closes');
    ok(!cn.opt.includes('Mathematics') && cm.opt.includes('Mathematics'), 'Commerce without Maths does not list Mathematics as an optional subject'); }
}
{ // free quick checks: shared weight with the self-rating, optional for the server, carried into the detailed score
  const E2 = (await import('../src/utils/careerEngine.js')).default, D2 = await import('../src/utils/detailed.js');
  const base = mk('IX', '', 'rand'), right = { ...base }, wrong = { ...base };
  E2.OBJ.forEach(([id, , , k]) => { right['o_' + id] = k; wrong['o_' + id] = (k + 1) % 4; });
  const sr = E2.compute(right, '810', '').str, sw = E2.compute(wrong, '810', '').str;
  ok(sr.num > sw.num && sr.spa > sw.spa && E2.validAnswers(right, '810', '') && !E2.validAnswers({ ...base, o_num: 9 }, '810', ''), 'free quick checks lift or lower the strengths score; bad values rejected');
  ok(D2.fromFree(right).fo_num === 1 && D2.fromFree(wrong).fo_num === 0 && D2.fromFree(base).fo_num === undefined, 'free quick checks carry into the detailed report');
}
{ // EduWatch PDF upload from the admin panel
  const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
  ok((await call('POST', '/career/admin/eduwatch/upload', { name: 'e9.pdf', data: 'data:text/plain;base64,aGk=' }, TA)).s === 400, 'EduWatch upload rejects non-PDF');
  ok((await call('POST', '/career/admin/eduwatch/edition', { link: '/Users/me/Desktop/x.pdf' }, TA)).s === 400, 'a local file path is refused with a clear message');
  const up = await call('POST', '/career/admin/eduwatch/upload', { name: 'e9.pdf', data: pdf, title: 'EduWatch 9' }, TA);
  ok(up.s === 200 && up.j.link.startsWith('/api/career/eduwatch/file') && up.j.title === 'EduWatch 9', 'EduWatch PDF uploaded and published');
  const f = await fetch(base + '/career/eduwatch/file'); ok(f.status === 200 && f.headers.get('content-type') === 'application/pdf' && (await f.text()).startsWith('%PDF'), 'students can download the uploaded PDF');
  ok((await call('POST', '/career/admin/eduwatch/upload', { name: 'e9.pdf', data: pdf }, TC)).s === 403, 'counsellor cannot upload');
}
{ // Resources (PDFs for students) and the bell
  const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
  const SU = { 'Content-Type': 'application/json', Authorization: tok({ id: crypto.randomUUID() }, 'individual') };
  ok((await call('GET', '/career/resources', null, SU)).j.resources.length === 0, 'no resources at first');
  ok((await call('POST', '/career/admin/resources', { title: 'NEET Guide', name: 'n.pdf', data: pdf }, TC)).s === 403, 'counsellor cannot add a resource');
  ok((await call('POST', '/career/admin/resources', { title: 'NEET Guide', name: 'n.txt', data: 'data:text/plain;base64,aGk=' }, TA)).s === 400, 'resource must be a PDF');
  ok((await call('POST', '/career/admin/resources', { title: 'x', name: 'n.pdf', data: pdf }, TA)).s === 400, 'resource needs a title');
  const add = await call('POST', '/career/admin/resources', { title: 'NEET Guide', description: 'Plan your prep', name: 'n.pdf', data: pdf }, TA);
  ok(add.s === 200 && add.j.id, 'admin adds a resource');
  { const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]).toString('base64');
    ok((await call('POST', '/career/admin/resources', { title: 'Team Brochure', name: 'b.png', data: png, audience: 'all' }, TA)).s === 400, 'an image cannot be a student resource');
    const tm = await call('POST', '/career/admin/resources', { title: 'Team Brochure', name: 'b.png', data: png, audience: 'team' }, TA); ok(tm.s === 200, 'admin adds a team-only image resource');
    ok((await call('GET', '/career/resources', null, SU)).j.resources.every(r => r.title !== 'Team Brochure'), 'students never see team-only resources');
    ok((await call('GET', '/career/resources/' + tm.j.id + '/file', null, SU)).s === 404, 'students cannot open a team-only file');
    ok((await call('GET', '/career/admin/resources/' + tm.j.id + '/file', null, TC)).s === 200, 'counsellors can open a team-only file');
    ok((await call('GET', '/career/notifications', null, SU)).j.items.every(i => !/Team Brochure/.test(i.title)), 'team-only files never reach the bell'); }
  let L = (await call('GET', '/career/resources', null, SU)).j.resources;
  ok(L.length === 1 && L[0].isNew === true && L[0].title === 'NEET Guide', 'student sees it at once with a New flag');
  let N = (await call('GET', '/career/notifications', null, SU)).j;
  ok(N.unread >= 1 && N.items.some(i => i.type === 'resource' && i.title === 'New resource: NEET Guide' && !i.read), 'the bell shows the new resource by name');
  ok(N.items.some(i => i.type === 'eduwatch' && i.title.startsWith('New EduWatch edition')), 'the bell shows the new EduWatch edition');
  const fr = await fetch(base + '/career/resources/' + add.j.id + '/file', { headers: SU }); ok(fr.status === 200 && (await fr.text()).startsWith('%PDF'), 'student can open the PDF');
  ok((await fetch(base + '/career/resources/' + add.j.id + '/file')).status === 401, 'file needs sign-in');
  ok((await call('GET', '/career/resources', null, SU)).j.resources[0].isNew === false, 'New capsule clears once opened');
  ok((await call('POST', '/career/notifications/read', { keys: N.items.map(i => i.key) }, SU)).s === 200 && (await call('GET', '/career/notifications', null, SU)).j.unread === 0, 'mark all read clears the bell count');
  ok((await call('DELETE', '/career/admin/resources/' + add.j.id, null, TA)).s === 403, 'resource delete needs the delete password');
  ok((await call('DELETE', '/career/admin/resources/' + add.j.id, null, { ...TA, 'x-delete-password': 'del-pass' })).s === 200 && (await call('GET', '/career/resources', null, SU)).j.resources.length === 0, 'resource deleted');
}
{ // names are always in initial capitals
  const { properName } = await import('../src/utils/name.js');
  ok(properName('  aarav   SHARMA ') === 'Aarav Sharma' && properName("riya o'neil-singh") === "Riya O'Neil-Singh" && properName('') === '', 'a child\'s name is always saved in initial capitals');
}

{ // Build 19: Student IDs, School plan, upgrades, payments, prices, access and retention
  const sj = b => call('POST', '/career/school-join', { schoolCode: 'TPS1', name: 'Fee Kid', classLabel: 'IX', section: 'b', roll: '91', password: 'secret1', consent: true, ...b });
  const j1 = await sj({}); ok(j1.s === 200 && j1.j.accessToken, 'build 19: a school student registers');
  const SH = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + j1.j.accessToken };
  const L = (await pool.query("SELECT * FROM cd_leads WHERE student_name='Fee Kid'")).rows[0];
  ok(/^NS-TPS1-\d{4}$/.test(L.student_code) && L.reg_class, 'school student gets NS-<SCHOOL>-0001 style ID and class on registration: ' + L.student_code);
  ok((await sj({ name: 'Second Kid', roll: '92' })).s === 200 && (await pool.query("SELECT student_code FROM cd_leads WHERE student_name='Second Kid'")).rows[0].student_code !== L.student_code, 'every student gets a different ID');
  const D0 = (await pool.query('SELECT * FROM cd_detailed WHERE lead_id=$1', [L.id])).rows[0];
  ok(D0.plan_key === 'FB-SCHOOL', 'school students start on the School plan');
  ok((await call('POST', '/career/admin/schools', { name: 'Reserved', code: 'IND' }, TA)).s === 400, 'the code IND is reserved for individual students');
  ok((await call('PATCH', '/career/admin/schools/' + sid, { feePerStudent: 450 }, TA)).j.school.feePerStudent === 450, 'school fee per student saved');
  const q = (await call('GET', '/career/admin/leads/' + L.id + '/upgrade-quote', null, TA)).j.quote;
  ok(q.options.map(o => o.key).join() === 'FB-EXPLORE,FB-NAVIGATE' && q.options[0].amount === 3999 - 450, 'school student can upgrade to Explore or Navigate, credit = school fee');
  const me = (await call('GET', '/career/detailed/me', null, SH)).j; ok(me.student.studentCode === L.student_code, 'the student sees their ID on the dashboard');
  const pay = { amount: 3549, date: '2026-12-14', mode: 'UPI', reference: 'UTR123', jvNo: 'JV-77', invoiceNo: 'INV-2026-001', file: { name: 'inv.png', data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' } };
  ok((await call('POST', '/career/admin/leads/' + L.id + '/upgrade', { toPlan: 'FB-EXPLORE', ...pay, file: { name: 'x.png', data: 'data:image/png;base64,AAAA' } }, TA)).s === 400, 'a fake attachment is refused');
  ok((await call('POST', '/career/admin/leads/' + L.id + '/upgrade', { toPlan: 'FB-EXPLORE', ...pay }, TA)).j.ok, 'staff upgrade the student to Explore');
  ok((await pool.query('SELECT plan_key FROM cd_detailed WHERE lead_id=$1', [L.id])).rows[0].plan_key === 'FB-EXPLORE', 'plan changed');
  ok((await call('POST', '/career/admin/leads/' + L.id + '/upgrade', { toPlan: 'FB-DISCOVER', ...pay }, TA)).s === 400 && (await call('POST', '/career/admin/leads/' + L.id + '/upgrade', { toPlan: 'FB-EXPLORE', ...pay }, TA)).s === 400, 'no downgrade and no repeat');
  const q2 = (await call('GET', '/career/admin/leads/' + L.id + '/upgrade-quote', null, TA)).j.quote; ok(q2.options.map(o => o.key).join() === 'FB-NAVIGATE', 'Explore can only go to Navigate');
  const tx = (await call('GET', '/career/admin/transactions?leadId=' + L.id, null, TA)).j.transactions;
  ok(tx.length === 1 && tx[0].kind === 'upgrade' && tx[0].jvNo === 'JV-77' && tx[0].invoiceNo === 'INV-2026-001' && tx[0].hasFile, 'the upgrade payment is recorded with JV, invoice number and file');
  const fr = await call('GET', '/career/admin/transactions/' + tx[0].id + '/file', null, TA); ok(fr.s === 200 && /image\/png/.test(fr.r.headers.get('content-type')), 'the attached invoice can be opened');
  ok((await call('POST', '/career/admin/transactions', { schoolId: sid, amount: 90000, date: '2026-12-14', mode: 'Bank', jvNo: 'JV-80' }, TC)).s === 403 && (await call('POST', '/career/admin/transactions', { schoolId: sid, amount: 90000, date: '2026-12-14', mode: 'Bank', jvNo: 'JV-80', invoiceNo: 'INV-S1' }, TA)).j.id, 'only an admin records school payments');
  ok((await call('GET', '/career/admin/transactions?schoolId=' + sid, null, TA)).j.transactions.some(t => t.kind === 'school' && t.jvNo === 'JV-80'), 'school payments are listed for the school');
  ok((await call('GET', '/career/admin/transactions.csv', null, TA)).s === 200 && (await call('GET', '/career/admin/transactions.csv', null, TC)).s === 403, 'CSV export is admin only');
  ok((await call('PUT', '/career/admin/prices', { prices: { 'FB-NAVIGATE': 6500 } }, TA)).j.ok && (await call('GET', '/career/admin/leads/' + L.id + '/upgrade-quote', null, TA)).j.quote.options[0].price === 6500, 'a changed price list changes the quote');
  await call('PUT', '/career/admin/prices', { prices: { 'FB-NAVIGATE': 5999 } }, TA);
  // access
  ok((await call('POST', '/career/admin/leads/' + L.id + '/access', { action: 'close' }, TA)).j.access.state === 'locked', 'staff can close a dashboard');
  const lk = (await call('GET', '/career/detailed/me', null, SH)).j; ok(lk.locked === true && !lk.result && !lk.items, 'a locked student gets no report or answers');
  ok((await call('GET', '/career/resources', null, SH)).s === 403 || !(await call('GET', '/career/resources', null, SH)).j.resources.length, 'resources are locked too');
  ok((await call('POST', '/career/admin/leads/' + L.id + '/access', { action: 'reopen' }, TA)).j.access.state === 'open', 'staff can reopen it');
  ok((await call('POST', '/career/admin/leads/' + L.id + '/access', { action: 'hold' }, TC)).s === 403, 'only an admin protects a record from deletion');
  // retention
  await call('POST', '/career/admin/leads/' + L.id + '/access', { action: 'extend', until: '2020-01-01' }, TA);
  ok((await call('GET', '/career/admin/retention', null, TA)).j.dueNow.some(x => x.code === L.student_code), 'a student past the hold period is due for deletion');
  ok((await call('POST', '/career/admin/retention/run', {}, TA)).s >= 400, 'clean-up needs the delete password');
  const rr = await call('POST', '/career/admin/retention/run', {}, { ...TA, 'x-delete-password': 'del-pass' }); ok(rr.j.purged.some(x => x.code === L.student_code), 'automatic clean-up deletes the expired student');
  const L2 = (await pool.query('SELECT * FROM cd_leads WHERE id=$1', [L.id])).rows[0];
  ok(L2.purged_at && L2.student_code === L.student_code && L2.mobile !== undefined && L2.answers == null, 'contact details and ID are kept, answers are deleted');
  ok((await pool.query('SELECT COUNT(*) AS n FROM cd_transactions WHERE lead_id=$1', [L.id])).rows[0].n == 1 && (await pool.query('SELECT COUNT(*) AS n FROM cd_detailed WHERE lead_id=$1', [L.id])).rows[0].n == 0, 'payment records stay, the dashboard record is gone');
  ok((await call('POST', '/career/school-login', { schoolCode: 'TPS1', classLabel: 'IX', section: 'B', roll: '91', password: 'secret1' })).s === 401, 'a deleted student can no longer log in');
}
{ // school code from the name, code change, payments hidden from counsellors
  const a = await call('POST', '/career/admin/schools', { name: 'Sanskriti School' }, TA); ok(a.j.school.code === 'SANS', 'auto code looks like the school name: ' + a.j.school.code);
  const b2 = await call('POST', '/career/admin/schools', { name: 'Sanskriti Valley' }, TA); ok(b2.j.school.code === 'SANS2', 'a second similar name gets a number');
  const pk = await call('PATCH', '/career/admin/schools/' + a.j.school.id, { code: 'sk' }, TA); console.log(pk.s, JSON.stringify(pk.j)); ok(pk.j.school.code === 'SK', 'admin can change the school code');
  ok((await call('PATCH', '/career/admin/schools/' + a.j.school.id, { code: 'SANS2' }, TA)).s === 409, 'a code already in use is refused');
  ok((await call('GET', '/career/admin/transactions', null, TC)).s === 403 && (await call('GET', '/career/admin/leads/1/upgrade-quote', null, TC)).s === 403 && (await call('POST', '/career/admin/leads/1/upgrade', {}, TC)).s === 403, 'counsellors cannot see or record payments');
}
{ const dsh = await call('GET', '/career/admin/school-dashboard/' + sid, null, TA);
  ok(dsh.s === 200 && dsh.j.funnel.registered >= 1 && dsh.j.classes.length === 5 && Array.isArray(dsh.j.students) && dsh.j.students.every(x => x.stage), 'school dashboard returns progress, classes and students');
  ok(dsh.j.students.every(x => !('mobile' in x) && !('email' in x)), 'the dashboard carries no contact details');
  ok((await call('GET', '/career/admin/school-dashboard/' + sid, null, TC)).s === 403, 'only admins open the school dashboard'); }
{ const ad = await call('POST', '/career/admin/price-items', { name: 'Single session', applies: 'All classes', price: 999, note: 'test' }, TA); ok(ad.j.ok, 'admin adds a price line');
  ok((await call('POST', '/career/admin/price-items', { name: 'x', price: 5 }, TA)).s === 400 && (await call('POST', '/career/admin/price-items', { name: 'Bad', price: -1 }, TA)).s === 400, 'bad price lines are refused');
  ok((await call('PATCH', '/career/admin/price-items/' + ad.j.id, { name: 'Single session', applies: 'Parents', price: 1200 }, TA)).j.ok && (await call('GET', '/career/admin/prices', null, TA)).j.items.find(i => i.id === ad.j.id).price === 1200, 'admin changes a price line');
  ok((await call('POST', '/career/admin/price-items', { name: 'Nope', price: 1 }, TC)).s === 403, 'counsellors cannot add prices');
  ok((await call('DELETE', '/career/admin/price-items/' + ad.j.id, null, TA)).s >= 400, 'delete asks for the delete password');
  ok((await call('DELETE', '/career/admin/price-items/' + ad.j.id, null, { ...TA, 'x-delete-password': 'del-pass' })).j.ok && !(await call('GET', '/career/admin/prices', null, TA)).j.items.some(i => i.id === ad.j.id), 'admin deletes a price line with the delete password'); }
console.log('\nALL PASSED'); srv.close(); process.exit(0);
