// Staff chat. Rules (set by the owner):
//  - Admins can write to anyone, one person at a time or to a group.
//  - A conversation between admins is seen only by the admins taking part, never by other admins.
//  - Counsellors can write only to admins, one or several. They never see other counsellors, or their names.
//  - When an admin writes to all counsellors, each counsellor gets a separate private conversation with that admin only.
// A conversation is only ever listed to people who are in it.
import express from 'express';
import crypto from 'crypto';
import { requireAuth } from '../middleware/auth.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cut = (v, n) => String(v == null ? '' : v).slice(0, n);

export function createChatRouter(pool) {
  const router = express.Router();
  const wrap = f => (req, res) => f(req, res).catch(e => { console.error('chat:', e); res.status(500).json({ error: 'Something went wrong.' }); });
  const staff = (req, res, next) => (['platform_admin', 'counsellor'].includes(req.user.role) ? next() : res.status(403).json({ error: 'Staff access required.' }));
  router.use(requireAuth, staff);
  const isC = req => req.user.role === 'counsellor', me = req => req.user.userId;

  const active = async () => (await pool.query("SELECT id, full_name, role FROM users WHERE role IN ('counsellor','platform_admin') AND COALESCE(status,'active')='active' ORDER BY role DESC, full_name")).rows;

  // Who the caller may write to
  router.get('/people', wrap(async (req, res) => {
    const all = (await active()).filter(u => String(u.id) !== String(me(req)));
    const list = isC(req) ? all.filter(u => u.role === 'platform_admin') : all;
    res.json({ people: list.map(u => ({ id: u.id, name: u.full_name, role: u.role })), canBroadcast: !isC(req) });
  }));

  // A conversation as the caller may see it. Counsellors only ever see the names of admins in it.
  // (Kept as plain queries, one small lookup per conversation, so the same code runs on any Postgres.)
  const shape = async (c, p, req) => {
    const ps = (await pool.query('SELECT p.user_id, u.full_name, u.role FROM chat_participants p JOIN users u ON u.id=p.user_id WHERE p.conversation_id=$1', [c.id])).rows;
    const others = ps.filter(q => String(q.user_id) !== String(me(req)) && (!isC(req) || q.role === 'platform_admin'));
    const since = p.cleared_at || new Date(0), seen = p.last_read_at || p.joined_at || new Date(0);
    const msgs = (await pool.query('SELECT m.id, m.sender_id, m.body, m.created_at, u.full_name FROM chat_messages m JOIN users u ON u.id=m.sender_id WHERE m.conversation_id=$1 ORDER BY m.id DESC LIMIT 60', [c.id])).rows.filter(m => new Date(m.created_at) > since);
    const unread = msgs.filter(m => String(m.sender_id) !== String(me(req)) && new Date(m.created_at) > seen).length;
    return { id: c.id, kind: c.kind, leadKey: c.lead_key || '', members: others.map(q => ({ id: q.user_id, name: q.full_name, role: q.role })), lastAt: c.last_message_at, unread, last: msgs[0] ? cut(msgs[0].body, 90) : '', lastBy: msgs[0] ? msgs[0].full_name : '' };
  };
  const myRows = async (req, lead) => (await pool.query('SELECT c.*, p.last_read_at, p.cleared_at, p.joined_at FROM chat_conversations c JOIN chat_participants p ON p.conversation_id=c.id WHERE p.user_id=$1' + (lead ? ' AND c.lead_key=$2' : '') + ' ORDER BY c.last_message_at DESC, c.id DESC LIMIT 200', lead ? [me(req), lead] : [me(req)])).rows
    .filter(c => !c.cleared_at || new Date(c.last_message_at) > new Date(c.cleared_at));
  router.get('/conversations', wrap(async (req, res) => {
    const out = []; for (const c of await myRows(req, cut(req.query.lead, 40))) out.push(await shape(c, c, req));
    res.json({ conversations: out, unread: out.reduce((a, c) => a + c.unread, 0) });
  }));
  router.get('/unread', wrap(async (req, res) => {
    let n = 0; for (const c of await myRows(req, '')) n += (await shape(c, c, req)).unread;
    res.json({ unread: n });
  }));

  // Is the caller in this conversation? Anyone else gets "not found", never a hint it exists.
  const mine = async (req, res) => {
    const id = Number(req.params.id);
    const p = Number.isInteger(id) ? (await pool.query('SELECT p.*, c.lead_key, c.kind FROM chat_participants p JOIN chat_conversations c ON c.id=p.conversation_id WHERE p.conversation_id=$1 AND p.user_id=$2', [id, me(req)])).rows[0] : null;
    if (!p) { res.status(404).json({ error: 'Conversation not found.' }); return null; }
    return { id, p };
  };
  router.get('/conversations/:id', wrap(async (req, res) => {
    const m = await mine(req, res); if (!m) return;
    const since = m.p.cleared_at;
    const rows = (await pool.query(`SELECT m.id, m.sender_id, m.body, m.created_at, u.full_name, u.role FROM chat_messages m JOIN users u ON u.id=m.sender_id WHERE m.conversation_id=$1 ORDER BY m.id ASC LIMIT 500`, [m.id])).rows.filter(r => !since || new Date(r.created_at) > new Date(since));
    await pool.query('UPDATE chat_participants SET last_read_at=now() WHERE conversation_id=$1 AND user_id=$2', [m.id, me(req)]);
    const c = (await pool.query('SELECT c.*, p.last_read_at, p.cleared_at, p.joined_at FROM chat_conversations c JOIN chat_participants p ON p.conversation_id=c.id WHERE c.id=$1 AND p.user_id=$2', [m.id, me(req)])).rows[0];
    res.json({ conversation: await shape(c, c, req), messages: rows.map(r => ({ id: r.id, mine: String(r.sender_id) === String(me(req)), by: r.full_name, role: r.role, body: r.body, at: r.created_at })) });
  }));
  router.post('/conversations/:id/messages', wrap(async (req, res) => {
    const m = await mine(req, res); if (!m) return;
    const body = cut((req.body || {}).body, 4000).trim(); if (!body) return res.status(400).json({ error: 'Type a message first.' });
    await pool.query('INSERT INTO chat_messages (conversation_id,sender_id,body) VALUES ($1,$2,$3)', [m.id, me(req), body]);
    await pool.query('UPDATE chat_conversations SET last_message_at=now() WHERE id=$1', [m.id]);
    await pool.query('UPDATE chat_participants SET last_read_at=now() WHERE conversation_id=$1 AND user_id=$2', [m.id, me(req)]);
    res.json({ ok: true });
  }));
  // "Clear for me": hides the history for the caller only; a new message brings the conversation back
  router.post('/conversations/:id/clear', wrap(async (req, res) => {
    const m = await mine(req, res); if (!m) return;
    await pool.query('UPDATE chat_participants SET cleared_at=now(), last_read_at=now() WHERE conversation_id=$1 AND user_id=$2', [m.id, me(req)]);
    res.json({ ok: true });
  }));

  // Start a conversation. body: { to: [userId...] | 'admins' | 'counsellors' | 'everyone', message, leadKey? }
  const direct = async (a, b, leadKey, by) => {
    const mineIds = (await pool.query("SELECT c.id FROM chat_conversations c JOIN chat_participants p ON p.conversation_id=c.id WHERE p.user_id=$1 AND c.kind='direct' AND c.broadcast_group IS NULL AND COALESCE(c.lead_key,'')=$2 ORDER BY c.id", [a, leadKey || ''])).rows.map(r => r.id);
    let ex = null; for (const id of mineIds) if ((await pool.query('SELECT 1 FROM chat_participants WHERE conversation_id=$1 AND user_id=$2', [id, b])).rows[0]) { ex = { id }; break; }
    if (ex) return ex.id;
    return create('direct', [a, b], leadKey, by, null);
  };
  const create = async (kind, members, leadKey, by, group) => {
    const c = (await pool.query('INSERT INTO chat_conversations (lead_key,kind,created_by,broadcast_group) VALUES ($1,$2,$3,$4) RETURNING id', [leadKey || null, kind, by, group])).rows[0];
    for (const u of [...new Set(members.map(String))]) await pool.query('INSERT INTO chat_participants (conversation_id,user_id) VALUES ($1,$2)', [c.id, u]);
    return c.id;
  };
  router.post('/conversations', wrap(async (req, res) => {
    const b = req.body || {}, message = cut(b.message, 4000).trim(); if (!message) return res.status(400).json({ error: 'Type a message first.' });
    const all = (await active()).filter(u => String(u.id) !== String(me(req)));
    const admins = all.filter(u => u.role === 'platform_admin'), cons = all.filter(u => u.role === 'counsellor');
    let want;
    if (b.to === 'admins') want = admins; else if (b.to === 'counsellors') want = cons; else if (b.to === 'everyone') want = all;
    else if (Array.isArray(b.to)) { const set = new Set(b.to.filter(x => UUID.test(String(x))).map(String)); want = all.filter(u => set.has(String(u.id))); }
    else want = [];
    if (isC(req) && b.to !== 'admins' && Array.isArray(b.to) === false) want = [];
    if (isC(req) && want.some(u => u.role !== 'platform_admin')) return res.status(403).json({ error: 'You can message admins only.' });
    if (!want.length) return res.status(400).json({ error: 'Choose who to write to.' });
    let leadKey = cut(b.leadKey, 40) || null;
    if (leadKey) {
      const mm = /^([ucsm]):(.+)$/.exec(leadKey); if (!mm) return res.status(400).json({ error: 'Bad lead.' });
      if (isC(req)) { // a counsellor may only chat about a lead that is assigned to them
        const T = { u: ['users', 'id', "AND role='individual'"], c: ['cd_leads', 'id', ''], s: ['schools', 'id', ''], m: ['crm_leads', 'id', ''] }[mm[1]];
        const id = mm[1] === 'c' || mm[1] === 'm' ? Number(mm[2]) : mm[2];
        const o = (await pool.query(`SELECT assigned_to FROM ${T[0]} WHERE ${T[1]}=$1 ${T[2]}`, [id])).rows[0];
        if (!o || String(o.assigned_to) !== String(me(req))) return res.status(404).json({ error: 'Lead not found.' });
      }
    }
    const ids = []; const wa = want.filter(u => u.role === 'platform_admin'), wc = want.filter(u => u.role === 'counsellor');
    // admins: one person = direct, several = a group of exactly those people
    if (wa.length === 1) ids.push(await direct(me(req), wa[0].id, leadKey, me(req)));
    else if (wa.length > 1) ids.push(await create('group', [me(req), ...wa.map(u => u.id)], leadKey, me(req), null));
    // counsellors: always a private conversation each, so no counsellor ever sees another
    const grp = wc.length > 1 ? crypto.randomUUID() : null;
    for (const u of wc) ids.push(wc.length > 1 ? await create('direct', [me(req), u.id], leadKey, me(req), grp) : await direct(me(req), u.id, leadKey, me(req)));
    for (const id of ids) {
      await pool.query('INSERT INTO chat_messages (conversation_id,sender_id,body) VALUES ($1,$2,$3)', [id, me(req), message]);
      await pool.query('UPDATE chat_conversations SET last_message_at=now() WHERE id=$1', [id]);
      await pool.query('UPDATE chat_participants SET last_read_at=now() WHERE conversation_id=$1 AND user_id=$2', [id, me(req)]);
    }
    res.json({ ok: true, ids, first: ids[0] });
  }));
  return router;
}
