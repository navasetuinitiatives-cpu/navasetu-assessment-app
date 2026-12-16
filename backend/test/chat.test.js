// Staff chat rules on an in-memory Postgres.
process.env.JWT_SECRET = 'test-secret'; process.env.NODE_ENV = 'test';
import express from 'express'; import assert from 'assert'; import fs from 'fs'; import jwt from 'jsonwebtoken'; import crypto from 'crypto'; import { newDb } from 'pg-mem';
const { createChatRouter } = await import('../src/routes/chat.js');
const db = newDb(); const { Pool } = db.adapters.createPg(); const pool = new Pool();
const sql = fs.readFileSync(new URL('../src/migrations/schema.sql', import.meta.url), 'utf8');
await pool.query(`CREATE TABLE users (id uuid PRIMARY KEY, email text, full_name text, role text, status text DEFAULT 'active', assigned_to uuid, lead_status text, created_at timestamp DEFAULT now())`);
await pool.query(`CREATE TABLE cd_leads (id serial PRIMARY KEY, assigned_to uuid)`); await pool.query(`CREATE TABLE schools (id uuid PRIMARY KEY, assigned_to uuid)`);
await pool.query('CREATE TABLE lead_meta (lead_key TEXT PRIMARY KEY, plan_key TEXT, note TEXT, updated_at TIMESTAMP DEFAULT now())');
for (const st of sql.slice(sql.indexOf('-- ===== Build 23')).split(';').filter(x => x.replace(/--.*$/gm, '').trim())) await pool.query(st);
const uid = () => crypto.randomUUID(); const U = {};
for (const [k, role] of [['A1', 'platform_admin'], ['A2', 'platform_admin'], ['A3', 'platform_admin'], ['C1', 'counsellor'], ['C2', 'counsellor'], ['C3', 'counsellor']]) { U[k] = uid(); await pool.query('INSERT INTO users (id,email,full_name,role) VALUES ($1,$2,$3,$4)', [U[k], k + '@x.com', 'Name' + k, role]); }
const L1 = (await pool.query('INSERT INTO crm_leads (name,assigned_to) VALUES ($1,$2) RETURNING id', ['Lead One', U.C1])).rows[0].id, L2 = (await pool.query('INSERT INTO crm_leads (name,assigned_to) VALUES ($1,$2) RETURNING id', ['Lead Two', U.C2])).rows[0].id;
const app = express(); app.use(express.json()); app.use('/api/chat', createChatRouter(pool));
const srv = app.listen(0), base = 'http://127.0.0.1:' + srv.address().port + '/api/chat';
const hd = k => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt.sign({ userId: U[k], email: 'x', role: k[0] === 'A' ? 'platform_admin' : 'counsellor' }, 'test-secret') });
const call = async (k, m, p, b) => { const r = await fetch(base + p, { method: m, headers: hd(k), body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})), raw: '' }; };
const ok = (c, m) => { assert(c, m); console.log('  ✓', m); }; const wait = () => new Promise(r => setTimeout(r, 15));
const names = (...ks) => ks.map(k => 'Name' + k);

ok((await fetch(base + '/people')).status === 401, 'anonymous rejected');
let r = await call('C1', 'GET', '/people');
ok(r.j.people.length === 3 && r.j.people.every(p => p.role === 'platform_admin') && !r.j.canBroadcast, 'a counsellor can pick only admins');
r = await call('A1', 'GET', '/people'); ok(r.j.people.length === 5 && r.j.canBroadcast, 'an admin can pick everyone else');
r = await call('C1', 'POST', '/conversations', { to: [U.C2], message: 'hi' }); ok(r.s === 403, 'a counsellor cannot message another counsellor');
r = await call('C1', 'POST', '/conversations', { to: 'everyone', message: 'hi' }); ok(r.s === 400, 'a counsellor cannot broadcast to everyone');
r = await call('C1', 'POST', '/conversations', { to: [uid()], message: 'hi' }); ok(r.s === 400, 'unknown recipient refused');
r = await call('A1', 'POST', '/conversations', { to: [U.C1], message: '   ' }); ok(r.s === 400, 'empty message refused');

// admin to all counsellors: three private conversations, no counsellor sees another
r = await call('A1', 'POST', '/conversations', { to: 'counsellors', message: 'Team meeting at 5' }); ok(r.j.ids.length === 3, 'broadcast makes one private conversation per counsellor');
for (const k of ['C1', 'C2', 'C3']) {
  const l = await call(k, 'GET', '/conversations'), s = JSON.stringify(l.j);
  ok(l.j.conversations.length === 1 && l.j.conversations[0].members.length === 1 && l.j.conversations[0].members[0].name === 'NameA1' && l.j.unread === 1, k + ' sees only the admin and one unread message');
  ok(!names('C1', 'C2', 'C3').some(n => s.includes(n)), k + ' response carries no counsellor name');
}
// counsellor replies: only that admin sees it
const c1conv = (await call('C1', 'GET', '/conversations')).j.conversations[0].id;
r = await call('C1', 'GET', '/conversations/' + c1conv); ok(r.j.messages.length === 1 && r.j.messages[0].by === 'NameA1' && !r.j.messages[0].mine, 'counsellor reads the admin message');
ok((await call('C1', 'GET', '/unread')).j.unread === 0, 'reading clears the unread count');
ok((await call('C2', 'GET', '/conversations/' + c1conv)).s === 404, 'another counsellor cannot open it');
ok((await call('A2', 'GET', '/conversations/' + c1conv)).s === 404, 'another admin cannot open it');
await wait(); r = await call('C1', 'POST', '/conversations/' + c1conv + '/messages', { body: 'Noted' }); ok(r.s === 200, 'counsellor replies');
ok((await call('A1', 'GET', '/unread')).j.unread === 1, 'the admin has one unread reply');
ok((await call('A2', 'GET', '/unread')).j.unread === 0 && (await call('A2', 'GET', '/conversations')).j.conversations.length === 0, 'other admins see nothing of it');
ok((await call('C2', 'POST', '/conversations/' + c1conv + '/messages', { body: 'x' })).s === 404, 'a non-member cannot post');

// admin to admin: visible only to those admins
r = await call('A1', 'POST', '/conversations', { to: [U.A2], message: 'private between us' }); const aa = r.j.first;
ok((await call('A2', 'GET', '/conversations')).j.conversations.some(c => c.id === aa) && !(await call('A3', 'GET', '/conversations')).j.conversations.some(c => c.id === aa), 'an admin to admin chat is hidden from the third admin');
ok((await call('A3', 'GET', '/conversations/' + aa)).s === 404, 'the third admin cannot open it by id either');
r = await call('A1', 'POST', '/conversations', { to: [U.A2], message: 'again' }); ok(r.j.first === aa, 'the same pair reuses one conversation');
r = await call('A1', 'POST', '/conversations', { to: [U.A2, U.A3], message: 'three of us' }); const grp = r.j.first;
ok((await call('A3', 'GET', '/conversations')).j.conversations.some(c => c.id === grp && c.kind === 'group' && c.members.length === 2), 'an admin group lists its members');
// counsellor to several admins: a group of the counsellor and those admins only
r = await call('C3', 'POST', '/conversations', { to: [U.A1, U.A2], message: 'need help' }); const cg = r.j.first;
const ag = await call('A1', 'GET', '/conversations/' + cg);
ok(ag.s === 200 && (await call('A2', 'GET', '/conversations/' + cg)).s === 200 && (await call('A3', 'GET', '/conversations/' + cg)).s === 404, 'a counsellor group reaches only the admins chosen');
r = await call('C3', 'POST', '/conversations', { to: 'admins', message: 'all admins please' }); ok((await call('A3', 'GET', '/conversations/' + r.j.first)).s === 200, 'a counsellor can write to all admins');
const seenByC3 = JSON.stringify((await call('C3', 'GET', '/conversations/' + cg)).j); ok(!names('C1', 'C2').some(n => seenByC3.includes(n)), 'no counsellor name appears in a counsellor group');

// clear for me
r = await call('A2', 'POST', '/conversations/' + aa + '/clear'); ok(r.s === 200 && !(await call('A2', 'GET', '/conversations')).j.conversations.some(c => c.id === aa), 'clearing hides it for that person');
ok((await call('A1', 'GET', '/conversations')).j.conversations.some(c => c.id === aa), 'the other person still has it');
await wait(); await call('A1', 'POST', '/conversations/' + aa + '/messages', { body: 'new message' });
r = await call('A2', 'GET', '/conversations/' + aa); ok(r.j.messages.length === 1 && r.j.messages[0].body === 'new message', 'a new message brings it back without the cleared history');

// lead-linked chat
r = await call('C1', 'POST', '/conversations', { to: [U.A1], message: 'about my lead', leadKey: 'm:' + L1 }); ok(r.s === 200, 'a counsellor can chat about a lead assigned to them');
r = await call('C1', 'POST', '/conversations', { to: [U.A1], message: 'about theirs', leadKey: 'm:' + L2 }); ok(r.s === 404, 'but not about someone else\'s lead');
r = await call('A1', 'GET', '/conversations?lead=m:' + L1); ok(r.j.conversations.length === 1, 'the lead page lists its conversations');
r = await call('A2', 'GET', '/conversations?lead=m:' + L1); ok(r.j.conversations.length === 0, 'other admins do not see a lead chat they are not in');
console.log('CHAT ALL PASSED'); srv.close(); process.exit(0);
