// Blocking staff: leads move to Sahil, protected accounts, enforcement on live tokens.
process.env.JWT_SECRET = 'test-secret'; process.env.NODE_ENV = 'test';
import assert from 'assert'; import crypto from 'crypto'; import jwt from 'jsonwebtoken'; import { newDb } from 'pg-mem';
const { blockStaff, unblockStaff } = await import('../src/utils/staffAccess.js');
const { requireAuth, setAuthPool } = await import('../src/middleware/auth.js');
const { toolboxSearch } = await import('../src/utils/toolboxSearch.js');
await import('../public/exam-guide.js');
const db = newDb(); const { Pool } = db.adapters.createPg(); const pool = new Pool();
await pool.query("CREATE TABLE users (id uuid PRIMARY KEY, email text, role text, status text DEFAULT 'active', assigned_to uuid)");
await pool.query('CREATE TABLE cd_leads (id serial PRIMARY KEY, assigned_to uuid)');
await pool.query('CREATE TABLE crm_leads (id serial PRIMARY KEY, assigned_to uuid)');
const id = () => crypto.randomUUID(), ok = (c, m) => { assert(c, m); console.log('  ✓', m); };
const S = id(), V = id(), P = id(), C1 = id(), C2 = id();
for (const [u, e, r] of [[S, 'navasetuinitiatives@gmail.com', 'platform_admin'], [V, 'jasrotiavibhuti@gmail.com', 'platform_admin'], [P, 'poonam@x.com', 'platform_admin'], [C1, 'c1@x.com', 'counsellor'], [C2, 'c2@x.com', 'counsellor']]) await pool.query('INSERT INTO users (id,email,role) VALUES ($1,$2,$3)', [u, e, r]);
const lead = id(); await pool.query("ALTER TABLE users ADD COLUMN lead_flag int"); await pool.query("INSERT INTO users (id,email,role,assigned_to) VALUES ($1,'l@x.com','individual',$2)", [lead, C1]);
await pool.query('INSERT INTO cd_leads (assigned_to) VALUES ($1),($1),($2)', [C1, C2]); await pool.query('INSERT INTO crm_leads (assigned_to) VALUES ($1)', [C1]);

let r = await blockStaff(pool, P, S); ok(r.status === 400, 'Sahil cannot be blocked');
r = await blockStaff(pool, P, V); ok(r.status === 400, 'Vibhuti cannot be blocked');
r = await blockStaff(pool, C1, C1); ok(r.status === 400, 'nobody can block themselves');
r = await blockStaff(pool, S, id()); ok(r.status === 404, 'unknown staff member');
r = await blockStaff(pool, S, C1); ok(r.status === 200 && r.body.leadsMoved === 4, 'blocking moves all four leads');
ok((await pool.query('SELECT COUNT(*)::int n FROM cd_leads WHERE assigned_to=$1', [S])).rows[0].n === 2 && (await pool.query('SELECT COUNT(*)::int n FROM cd_leads WHERE assigned_to=$1', [C2])).rows[0].n === 1, 'they went to Sahil; the other counsellor keeps theirs');
ok((await pool.query('SELECT assigned_to FROM users WHERE id=$1', [lead])).rows[0].assigned_to === S, 'the student lead went to Sahil too');
ok((await pool.query('SELECT status FROM users WHERE id=$1', [C1])).rows[0].status === 'inactive', 'account is blocked');
// live token is refused once blocked
setAuthPool(pool);
const call = async uid => { let out = null; await requireAuth({ headers: { authorization: 'Bearer ' + jwt.sign({ userId: uid, email: 'x', role: 'counsellor' }, 'test-secret') } }, { status: s => ({ json: j => { out = s; } }) }, () => { out = 'next'; }); return out; };
ok(await call(C1) === 403, 'a blocked counsellor with a live token is refused');
ok(await call(C2) === 'next', 'an active counsellor passes');
r = await unblockStaff(pool, C1); ok(r.status === 200 && await call(C1) === 'next', 'unblocking restores the login');
ok((await pool.query('SELECT COUNT(*)::int n FROM crm_leads WHERE assigned_to=$1', [S])).rows[0].n === 1, 'their leads stay with Sahil after unblocking');

// search sense checks
const e = globalThis.NSEXAMS, q = async t => (await toolboxSearch({ query: async () => ({ rows: [] }) }, t, e));
let res = await q('entrance exams for designing'); const ex = res.filter(x => x.type === 'Exam').map(x => x.title).join('|');
ok(/NIFT/.test(ex) && /UCEED/.test(ex) && !/JEE Main|CLAT|NEET/.test(ex), 'design question lists design exams only');
res = await q('exams for doctor'); ok(res.some(x => x.title === 'NEET-UG') && !res.some(x => x.title === 'CLAT'), 'doctor question finds NEET');
res = await q('NPAT 2027 dates'); ok(res[0].title === 'NMIMS NPAT' && res.some(x => /NPAT 2027/.test(x.title)), 'NPAT question finds the exam and the 2027 sheet');
res = await q('entrance exam'); ok(res.length === 1 && res[0].type === 'Tip', 'a question with no subject asks for one');
console.log('\nSTAFF ALL PASSED');
