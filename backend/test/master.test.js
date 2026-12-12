// Master lead sheet, counsellor home and password-gated deletes on an in-memory Postgres.
process.env.JWT_SECRET = 'test-secret'; process.env.NODE_ENV = 'test';
import express from 'express'; import assert from 'assert'; import fs from 'fs'; import jwt from 'jsonwebtoken'; import bcrypt from 'bcryptjs'; import crypto from 'crypto'; import { newDb } from 'pg-mem';
const { createMasterRouter } = await import('../src/routes/master.js');
const db = newDb(); const { Pool } = db.adapters.createPg(); const pool = new Pool();
const sql = fs.readFileSync(new URL('../src/migrations/schema.sql', import.meta.url), 'utf8');
await pool.query(`CREATE TABLE users (id uuid PRIMARY KEY, email text, full_name text, role text, status text DEFAULT 'active', password_hash text, phone_number text, city text, state text, lead_status text DEFAULT 'fresh_lead', assigned_to uuid, deleted_at timestamp, display_title text, profile_photo text, created_at timestamp DEFAULT now())`);
await pool.query(`CREATE TABLE schools (id uuid PRIMARY KEY, name text, district text, state text, contact_name text, contact_phone text, contact_email text, status text DEFAULT 'active', assigned_to uuid, lead_status text DEFAULT 'fresh_lead', created_at timestamp DEFAULT now())`);
await pool.query(`CREATE TABLE school_teachers (id uuid PRIMARY KEY, school_id uuid, user_id uuid)`);
for (const st of sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS cd_schools')).split(';').filter(x => x.trim())) { try { await pool.query(st); } catch (e) { /* ALTERs on stub tables */ } }
for (const q of ['cd_schools_id_seq', 'cd_submissions_id_seq', 'cd_leads_id_seq', 'lead_comms_id_seq', 'lead_events_id_seq']) { try { await pool.query(`CREATE SEQUENCE ${q}`); } catch (e) {} }
const uid = () => crypto.randomUUID(), ph = await bcrypt.hash('adminpw', 4);
const A = uid(), C1 = uid(), C2 = uid(), I1 = uid();
for (const [id, role, n, photo] of [[A, 'platform_admin', 'Boss', 'data:image/jpeg;base64,xx'], [C1, 'counsellor', 'Asha', null], [C2, 'counsellor', 'Ravi', null]]) await pool.query('INSERT INTO users (id,email,full_name,role,password_hash,profile_photo) VALUES ($1,$2,$3,$4,$5,$6)', [id, n + '@x.com', n, role, ph, photo]);
await pool.query("INSERT INTO users (id,email,full_name,role,assigned_to,lead_status) VALUES ($1,'p@x.com','Parent One','individual',$2,'submitted')", [I1, C1]);
await pool.query("INSERT INTO cd_leads (source,student_name,class_label,status,assigned_to,mobile,contact_name) VALUES ('demo','Kid A','IX','interested',$1,'999','Pa A')", [C1]);
await pool.query("INSERT INTO cd_leads (source,student_name,class_label,status,assigned_to,contact_name,mobile) VALUES ('school','Kid B','XI','new',$1,'Pa B','888')", [C2]);
await pool.query("INSERT INTO cd_leads (source,student_name,class_label,status,contact_name,mobile) VALUES ('demo','Kid C','X','converted','Pa C','777')");
const sch = (await pool.query("INSERT INTO schools (id,name,district,state,assigned_to) VALUES ('11111111-1111-4111-8111-111111111111','Army School','Pune','MH',$1) RETURNING id", [C2])).rows[0].id;
const tok = (id, role) => 'Bearer ' + jwt.sign({ userId: id, email: 'x', role }, 'test-secret'), hd = (id, role, x = {}) => ({ 'Content-Type': 'application/json', Authorization: tok(id, role), ...x });
const app = express(); app.use(express.json()); app.use('/api/master', createMasterRouter(pool));
const srv = app.listen(0), base = 'http://127.0.0.1:' + srv.address().port + '/api/master';
const call = async (m, p, b, h) => { const r = await fetch(base + p, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const ok = (c, m) => { assert(c, m); console.log('  ✓', m); };
const TA = hd(A, 'platform_admin'), T1 = hd(C1, 'counsellor'), T2 = hd(C2, 'counsellor');

ok((await call('GET', '/summary')).s === 401, 'anonymous rejected');
let r = await call('GET', '/leads', null, TA);
ok(r.j.total === 5, 'admin sees all 5 leads: ' + r.j.total);
ok(new Set(r.j.leads.map(l => l.category)).size === 4, 'all four categories present');
ok(r.j.leads.find(l => l.name === 'Parent One').stage === 'fresh_lead' && r.j.leads.find(l => l.name === 'Kid A').stage === 'contacted' && r.j.leads.find(l => l.name === 'Kid C').stage === 'plan_taken', 'old statuses map to the new stages');
r = await call('GET', '/leads', null, T1);
ok(r.j.total === 2 && !r.j.canTransfer, 'counsellor sees only own leads (2)');
r = await call('GET', '/leads?counsellor=' + C2, null, T1);
ok(r.j.total === 2 && r.j.leads.every(l => l.assignedTo === C1), 'a counsellor cannot ask for someone else\'s leads');
r = await call('GET', '/summary', null, TA);
const asha = r.j.counsellors.find(c => c.name === 'Asha');
ok(asha.total === 2 && asha.stages.contacted === 1 && asha.stages.fresh_lead === 1 && r.j.unassigned.total === 1 && r.j.totals.total === 5, 'summary counts per counsellor, unassigned and total');
ok(r.j.counsellors.some(c => c.name === 'Boss'), 'an admin with a photo gets a blob too');
r = await call('GET', '/summary', null, T1);
ok(r.j.counsellors.length === 1 && r.j.counsellors[0].name === 'Asha' && r.j.unassigned === null, 'counsellor home shows only their own blob');
// status
const kidA = (await call('GET', '/leads?q=kid a', null, TA)).j.leads[0];
ok((await call('PUT', '/leads/' + kidA.key + '/status', { stage: 'counselled' }, T2)).s === 404, 'counsellor cannot update another counsellor\'s lead');
ok((await call('PUT', '/leads/' + kidA.key + '/status', { stage: 'counselled' }, T1)).s === 200, 'counsellor updates own lead');
ok((await call('GET', '/leads?q=kid a', null, TA)).j.leads[0].stage === 'counselled', 'master sheet reflects the update');
ok((await call('PUT', '/leads/u:' + I1 + '/status', { stage: 'plan_taken' }, T1)).s === 200 && (await pool.query('SELECT lead_status FROM users WHERE id=$1', [I1])).rows[0].lead_status === 'plan_taken', 'individual lead stage written to the user record');
ok((await call('PUT', '/leads/' + kidA.key + '/status', { stage: 'bogus' }, T1)).s === 400, 'unknown stage rejected');
// transfer
ok((await call('PUT', '/leads/' + kidA.key + '/assign', { counsellorId: C2 }, T1)).s === 403, 'counsellor cannot transfer');
ok((await call('PUT', '/leads/' + kidA.key + '/assign', { counsellorId: C2 }, TA)).s === 200, 'admin transfers a lead');
ok((await call('GET', '/leads', null, T1)).j.total === 1 && (await call('GET', '/leads', null, T2)).j.total === 3, 'lead moved between counsellors');
ok((await call('PUT', '/leads/s:' + sch + '/assign', { counsellorId: I1 }, TA)).s === 400, 'cannot assign to a non-staff user');
ok((await call('PUT', '/leads/s:' + sch + '/status', { stage: 'contacted' }, T2)).s === 200, 'teacher-wellness school stage updated');
// delete password
ok((await call('DELETE', '/leads/' + kidA.key, null, TA)).s === 403, 'delete locked while no password set');
ok((await call('PUT', '/delete-password', { newPassword: 'abc123', accountPassword: 'wrong' }, TA)).s === 403, 'setting needs the admin\'s login password');
ok((await call('PUT', '/delete-password', { newPassword: 'abc123', accountPassword: 'adminpw' }, T1)).s === 403, 'counsellor cannot set it');
ok((await call('PUT', '/delete-password', { newPassword: 'abc123', accountPassword: 'adminpw' }, TA)).s === 200 && (await call('GET', '/delete-password', null, TA)).j.set === true, 'delete password set');
ok((await call('DELETE', '/leads/' + kidA.key, null, TA)).s === 403, 'delete refused without the password');
ok((await call('DELETE', '/leads/' + kidA.key, null, hd(A, 'platform_admin', { 'x-delete-password': 'nope' }))).s === 403, 'delete refused with a wrong password');
const DP = hd(A, 'platform_admin', { 'x-delete-password': 'abc123' });
ok((await call('DELETE', '/leads/' + kidA.key, null, hd(C1, 'counsellor', { 'x-delete-password': 'abc123' }))).s === 403, 'counsellor cannot delete even with the password');
ok((await call('DELETE', '/leads/' + kidA.key, null, DP)).s === 200 && (await call('GET', '/leads', null, TA)).j.total === 4, 'lead permanently deleted with the password');
ok((await call('DELETE', '/leads/u:' + I1, null, DP)).s === 200 && !(await pool.query('SELECT 1 FROM users WHERE id=$1', [I1])).rows.length, 'individual lead (user) permanently deleted');
ok((await call('DELETE', '/teacher-schools/' + sch, null, DP)).s === 200 && !(await pool.query('SELECT 1 FROM schools')).rows.length, 'teacher wellness school deleted');
ok((await pool.query("SELECT 1 FROM users WHERE role='platform_admin'")).rows.length === 1, 'staff untouched by lead deletes');

// ---- lead page: detail, communication log, events, plan, email ----
const kidB = (await call('GET', '/leads?q=kid b', null, TA)).j.leads[0];
let d = await call('GET', '/leads/' + kidB.key + '/detail', null, T2);
ok(d.s === 200 && d.j.name === 'Kid B' && d.j.category === 'school_programme' && d.j.fields.some(f => f[0] === 'Class'), 'counsellor opens own lead page');
ok((await call('GET', '/leads/' + kidB.key + '/detail', null, T1)).s === 404, 'another counsellor cannot open it');
ok((await call('POST', '/leads/' + kidB.key + '/comms', { type: 'call', direction: 'out', summary: 'Spoke to parent', body: 'Parent wants Navigate plan; call back Friday.' }, T2)).j.ok, 'communication logged');
ok((await call('POST', '/leads/' + kidB.key + '/comms', { type: 'call', summary: '' }, T2)).s === 400, 'summary is required');
d = await call('GET', '/leads/' + kidB.key + '/detail', null, T2);
ok(d.j.comms.length === 1 && d.j.comms[0].body.includes('Friday') && d.j.comms[0].created_by_name === 'Ravi', 'log shows details and who wrote it');
ok((await call('POST', '/leads/' + kidB.key + '/events', { title: 'Counselling call', startsAt: '2027-01-20T17:00', notes: 'Zoom' }, T2)).j.ok, 'event added');
ok((await call('GET', '/events', null, T2)).j.events.some(e => e.title === 'Counselling call' && e.leadName === 'Kid B') && !(await call('GET', '/events', null, T1)).j.events.length, 'calendar events respect ownership');
ok((await call('PUT', '/leads/' + kidB.key + '/plan', { planKey: 'CC-EXPLORE' }, T2)).j.ok && (await call('GET', '/leads/' + kidB.key + '/detail', null, T2)).j.plan.key === 'CC-EXPLORE', 'plan recorded on the lead');
ok((await call('PUT', '/leads/' + kidB.key + '/plan', { planKey: 'NOPE' }, T2)).s === 400, 'unknown plan rejected');
ok((await call('PUT', '/leads/' + kidB.key + '/note', { note: 'Prefers evenings' }, T2)).j.ok && (await call('GET', '/leads/' + kidB.key + '/detail', null, T2)).j.note === 'Prefers evenings', 'internal note saved');
let em = await call('POST', '/leads/' + kidB.key + '/email', { to: 'p@x.com', subject: 'Hello', body: 'Hi' }, T2);
ok(em.s === 503 && /not set up/.test(em.j.error), 'email says clearly when sending is not configured');
process.env.RESEND_API_KEY = 'k'; process.env.MAIL_FROM = 'NavaSetu <a@b.c>';
const realFetch = globalThis.fetch; let sent = null; globalThis.fetch = async (u, o) => { if (String(u).startsWith('https://api.resend.com')) { sent = JSON.parse(o.body); return { ok: true, json: async () => ({ id: 'x' }) }; } return realFetch(u, o); };
em = await call('POST', '/leads/' + kidB.key + '/email', { to: 'p@x.com', subject: 'Hello', body: 'Your session is confirmed' }, T2);
globalThis.fetch = realFetch;
ok(em.j.ok && sent.to[0] === 'p@x.com' && sent.from.includes('NavaSetu') && sent.text.includes('Your session is confirmed') && sent.text.includes('8448835109'), 'email goes out from NavaSetu with a signature');
d = await call('GET', '/leads/' + kidB.key + '/detail', null, T2);
ok(d.j.comms.some(c => c.type === 'email' && c.body.includes('To: p@x.com')), 'sent email is saved in the communication log');

// ---- password reset code ----
const R1 = uid(); await pool.query("INSERT INTO users (id,email,full_name,role,assigned_to) VALUES ($1,'r@x.com','Reset Kid','individual',$2)", [R1, C1]);
const uKey = 'u:' + R1;
const rc = await call('POST', '/leads/' + uKey + '/reset-code', {}, TA);
ok(rc.s === 200 && /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(rc.j.code), 'staff generates a reset code');
const row = (await pool.query('SELECT * FROM password_resets WHERE user_id=$1 AND used_at IS NULL', [R1])).rows;
ok(row.length === 1 && row[0].code_hash === crypto.createHash('sha256').update(rc.j.code.replace('-', '')).digest('hex') && !JSON.stringify(row).includes(rc.j.code), 'only a hash of the code is stored');
const rc2 = await call('POST', '/leads/' + uKey + '/reset-code', {}, TA);
ok((await pool.query('SELECT count(*)::int n FROM password_resets WHERE user_id=$1 AND used_at IS NULL', [R1])).rows[0].n === 1 && rc2.j.code !== rc.j.code, 'a new code cancels the earlier one');
ok((await call('POST', '/leads/' + uKey + '/reset-code', {}, T2)).s === 404, 'a counsellor cannot reset a lead that is not theirs');
const kidAkey = kidB.key;
ok((await call('POST', '/leads/' + kidAkey + '/reset-code', {}, TA)).s === 400, 'a lead with no login and no valid mobile is told to add one');
await pool.query("UPDATE cd_leads SET mobile='9876501234' WHERE id=$1", [Number(kidAkey.slice(2))]);
const nl = await call('POST', '/leads/' + kidAkey + '/reset-code', {}, TA); ok(nl.s === 200 && nl.j.newLogin && nl.j.mobile === '9876501234' && (await pool.query('SELECT count(*)::int n FROM password_resets WHERE lead_id IS NOT NULL AND used_at IS NULL')).rows[0].n === 1, 'a lead with no login gets a set-up code that creates one');
globalThis.__lastReset = rc2.j.code;

// ---- find a student and reset ----
ok((await call('GET', '/students?q=re', null, TA)).j.students.length === 0, 'search needs 3 characters');
const f1r = await call('GET', '/students?q=Reset Kid', null, TA); const f1 = f1r.j.students; ok(f1.length === 1 && f1[0].id === R1, 'admin finds a student by name');
ok((await call('GET', '/students?q=Reset Kid', null, T2)).j.students.length === 0 && (await call('GET', '/students?q=Reset Kid', null, T1)).j.students.length === 1, 'counsellor finds only their own students');
ok((await call('POST', '/students/' + R1 + '/reset-code', {}, T2)).s === 404, 'counsellor cannot reset another counsellor\'s student');
const sr = await call('POST', '/students/' + R1 + '/reset-code', {}, T1); ok(sr.s === 200 && /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(sr.j.code), 'counsellor resets their own student');
ok((await call('POST', '/students/' + uid() + '/reset-code', {}, TA)).s === 400, 'unknown student says there is no login');

// ---- free / paid ----
const all2 = (await call('GET', '/leads', null, TA)).j.leads;
ok(all2.every(l => l.key.startsWith('s:') || ['free', 'paid', 'school'].includes(l.client)), 'every student lead is marked free, paid or school');
ok(all2.filter(l => l.key.startsWith('c:') && l.category === 'school_programme').every(l => l.client === 'school') && (await call('GET', '/leads?client=school', null, TA)).j.leads.every(l => l.client === 'school'), 'school-programme leads are marked school and filterable');
const cdKey = all2.find(l => l.client === 'free' && l.key.startsWith('c:')); 
if (cdKey) { const id = Number(cdKey.key.slice(2)); await pool.query("INSERT INTO cd_detailed (lead_id,band,status,plan_key,stages) VALUES ($1,'810','draft','FB-NAVIGATE','{}')", [id]).catch(() => {}); 
  const after = (await call('GET', '/leads', null, TA)).j.leads.find(l => l.key === cdKey.key); ok(!after || after.client === 'paid', 'a lead that activates a plan becomes paid'); }
console.log('\nMASTER ALL PASSED'); srv.close(); process.exit(0);
