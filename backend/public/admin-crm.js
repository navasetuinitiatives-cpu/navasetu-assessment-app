/* Build 23: features brought over from NS CRM. Added leads, extra contacts, timeline, priority, and staff chat.
   Loaded after admin-home.js. Uses its helpers through window.NSHome and the page's api(). Colours come from the page's own CSS variables. */
(function () {
  const H = window.NSHome; if (!H) return;
  const { esc, modal, M, J } = H, isAdm = () => H.isAdm();
  const C = (p, o) => api('/chat' + p, o);
  const when = v => { try { return new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  const TYPES = [['Institution', 'School or institution'], ['Individual', 'Admissions or counselling client'], ['Working Professionals', 'Working professional']];
  const SUBS = ['Defence Schools', 'Private Schools', 'Government Schools', 'Career Counselling - School', 'Foreign UG', 'Online - UG', 'Online - PG', 'Online MBA/ Ex-MBAs', 'Career Counselling - Professional', 'Transition Support'];
  const sty = `<style>.nsb{background:var(--primary);color:#fff;border-radius:12px;padding:.5rem .75rem;max-width:80%;white-space:pre-wrap;word-break:break-word}.nsb.o{background:#F1F3F9;color:#1f2937}
  .nsr{border-top:1px solid var(--border);padding:.5rem 0;cursor:pointer;display:flex;gap:.5rem;align-items:center}.nsr:hover{background:#F8F9FD}.nsdot{background:var(--gold);color:#1f2937;border-radius:999px;font-size:.72rem;font-weight:700;min-width:1.2rem;text-align:center;padding:0 .35rem}
  .tl{border-left:2px solid var(--border);margin-left:.4rem;padding-left:.8rem}.tl>div{position:relative;padding:.35rem 0}.tl>div:before{content:'';position:absolute;left:-1.05rem;top:.7rem;width:.55rem;height:.55rem;border-radius:50%;background:var(--gold)}</style>`;

  /* ---------- add / edit a lead ---------- */
  function form(v, staffSel) {
    return `<label>Lead type</label><select id="fT">${TYPES.map(t => `<option value="${t[0]}" ${v.leadType === t[0] ? 'selected' : ''}>${t[1]}</option>`).join('')}</select>
    <label>Category</label><select id="fS"><option value="">None</option>${SUBS.map(s => `<option ${v.subcategory === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
    <label>Name of the lead (school, student or person)</label><input id="fN" maxlength="160" value="${esc(v.name || '')}">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem"><div><label>Contact person</label><input id="fCp" maxlength="120" value="${esc(v.contactPerson || '')}"></div><div><label>Designation</label><input id="fDe" maxlength="120" value="${esc(v.designation || '')}"></div>
    <div><label>Mobile</label><input id="fM" maxlength="30" value="${esc(v.mobile || '')}"></div><div><label>Email</label><input id="fE" maxlength="200" value="${esc(v.email || '')}"></div>
    <div><label>Location</label><input id="fL" maxlength="160" value="${esc(v.location || '')}"></div><div><label>School or institution</label><input id="fSc" maxlength="160" value="${esc(v.school || '')}"></div></div>
    ${staffSel || ''}<label>Notes</label><textarea id="fNo" rows="3" maxlength="2000">${esc(v.notes || '')}</textarea>`;
  }
  const read = m => { const g = s => m.querySelector(s).value; return { leadType: g('#fT'), subcategory: g('#fS'), name: g('#fN'), contactPerson: g('#fCp'), designation: g('#fDe'), mobile: g('#fM'), email: g('#fE'), location: g('#fL'), school: g('#fSc'), notes: g('#fNo') }; };
  function addLead(done) {
    const staffSel = isAdm() ? `<label>Counsellor</label><select id="fA"><option value="">Unassigned</option>${H.staff().map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>` : '';
    const m = modal(`<h2 style="margin-top:0">Add a lead</h2>${form({}, staffSel)}<label>Priority</label><select id="fP"><option value="">Not set</option><option>Urgent</option><option>High</option><option>Medium</option><option>Low</option></select>
      <div class="muted" id="fErr" style="color:#b91c1c;margin-top:.4rem"></div><div style="display:flex;gap:.5rem;margin-top:.8rem"><button class="btn" id="fGo" style="margin:0">Add lead</button><button class="btn secondary" id="fX" style="margin:0 0 0 auto">Cancel</button></div>`);
    m.querySelector('#fX').onclick = () => m.remove();
    m.querySelector('#fGo').onclick = async () => { const b = read(m); b.priority = m.querySelector('#fP').value; const a = m.querySelector('#fA'); if (a) b.assignedTo = a.value || null;
      try { await M('/leads', J('POST', b)); m.remove(); if (done) done(); } catch (e) { m.querySelector('#fErr').textContent = e.message; } };
  }
  function editLead(d, reload) {
    const c = d.crm || {}, m = modal(`<h2 style="margin-top:0">Edit details</h2>${form({ leadType: c.leadType, subcategory: c.subcategory, name: d.name, contactPerson: c.contactPerson, designation: c.designation, mobile: d.contact, email: d.email, location: c.location, school: c.school, notes: (d.fields.find(f => f[0] === 'Lead notes') || [])[1] }, '')}
      <div class="muted" id="fErr" style="color:#b91c1c;margin-top:.4rem"></div><div style="display:flex;gap:.5rem;margin-top:.8rem"><button class="btn" id="fGo" style="margin:0">Save</button><button class="btn secondary" id="fX" style="margin:0 0 0 auto">Cancel</button></div>`);
    m.querySelector('#fX').onclick = () => m.remove();
    m.querySelector('#fGo').onclick = async () => { try { await M('/leads/' + d.key + '/profile', J('PUT', read(m))); m.remove(); reload(); } catch (e) { m.querySelector('#fErr').textContent = e.message; } };
  }

  /* ---------- extra cards on every lead page ---------- */
  function leadExtras(host, d, reload) {
    const box = document.createElement('div'); box.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:1rem;align-items:start;margin-top:1rem';
    const tl = d.timeline || [];
    box.innerHTML = sty + `<div>
      <div class="card"><h3 style="margin-top:0">Priority${d.editable ? ' and details' : ''}</h3><div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap"><select id="xPr" style="width:auto"><option value="">Not set</option>${(d.priorities || []).map(p => `<option ${d.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select><span class="muted" id="xPrM"></span>${d.editable ? '<button class="btn secondary" id="xEd" style="margin:0 0 0 auto">Edit details</button>' : ''}</div></div>
      <div class="card"><h3 style="margin-top:0">Other contacts <span class="muted" style="font-weight:400">(${(d.contacts || []).length})</span></h3>
        ${(d.contacts || []).map(x => `<div style="border-top:1px solid var(--border);padding:.45rem 0;display:flex;gap:.5rem;align-items:center"><div style="flex:1"><b>${esc(x.name)}</b>${x.designation ? ' <span class="muted">' + esc(x.designation) + '</span>' : ''}<div class="muted" style="font-size:.82rem">${esc([x.phone, x.email].filter(Boolean).join(' · '))}</div></div><button class="btn secondary xDel" data-id="${x.id}" style="margin:0">Remove</button></div>`).join('') || '<p class="muted" style="margin-top:0">No other contacts yet, such as a principal, coordinator or parent.</p>'}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:.4rem;margin-top:.6rem"><input id="xcN" placeholder="Name" maxlength="120"><input id="xcD" placeholder="Designation" maxlength="120"><input id="xcP" placeholder="Phone" maxlength="30"><input id="xcE" placeholder="Email" maxlength="200"></div>
        <button class="btn secondary" id="xcAdd" style="margin-top:.5rem">Add contact</button> <span class="muted" id="xcM" style="color:#b91c1c"></span></div>
      <div class="card"><h3 style="margin-top:0">Timeline <span class="muted" style="font-weight:400">(${tl.length})</span></h3>${tl.length ? `<div class="tl">${tl.slice(0, 60).map(x => `<div><div style="font-weight:600">${esc(x.title)}</div><div class="muted" style="font-size:.78rem">${when(x.at)}${x.by ? ' · ' + esc(x.by) : ''}</div>${x.text ? `<div style="font-size:.85rem">${esc(x.text)}</div>` : ''}</div>`).join('')}</div>` : '<p class="muted" style="margin-top:0">Stage changes, hand-overs, calls, emails and events appear here.</p>'}</div></div>
      <div><div class="card"><h3 style="margin-top:0">Team chat on this lead</h3><div id="xChat"></div></div></div>`;
    host.appendChild(box);
    const $ = s => box.querySelector(s);
    $('#xPr').onchange = async () => { try { await M('/leads/' + d.key + '/priority', J('PUT', { priority: $('#xPr').value })); $('#xPrM').textContent = 'Saved.'; } catch (e) { $('#xPrM').textContent = e.message; } };
    if ($('#xEd')) $('#xEd').onclick = () => editLead(d, reload);
    $('#xcAdd').onclick = async () => { try { await M('/leads/' + d.key + '/contacts', J('POST', { name: $('#xcN').value, designation: $('#xcD').value, phone: $('#xcP').value, email: $('#xcE').value })); reload(); } catch (e) { $('#xcM').textContent = e.message; } };
    box.querySelectorAll('.xDel').forEach(b => b.onclick = async () => { try { await M('/leads/' + d.key + '/contacts/' + b.dataset.id, { method: 'DELETE' }); reload(); } catch (e) { alert(e.message); } });
    chatPanel($('#xChat'), { leadKey: d.key });
  }

  /* ---------- chat panel (used on lead pages and in the Messages tab) ---------- */
  async function chatPanel(host, opt) {
    let people = null, convs = [], openId = null, timer = null, composing = false;
    const q = opt.leadKey ? '?lead=' + encodeURIComponent(opt.leadKey) : '';
    const stop = () => { if (timer) clearInterval(timer); timer = null; };
    const label = c => (c.members.length ? c.members.map(m => m.name).join(', ') : 'Everyone you wrote to') + (c.kind === 'group' ? ' (group)' : '');
    async function list() {
      stop(); openId = null;
      try { convs = (await C('/conversations' + q)).conversations; } catch (e) { host.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
      host.innerHTML = `<div style="display:flex;gap:.5rem;align-items:center"><span class="muted">${convs.length ? convs.length + ' conversation' + (convs.length === 1 ? '' : 's') : 'No messages yet.'}</span><button class="btn" id="cNew" style="margin:0 0 0 auto">New message</button></div>
        ${convs.map(c => `<div class="nsr" data-id="${c.id}"><div style="flex:1;min-width:0"><b>${esc(label(c))}</b><div class="muted" style="font-size:.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.lastBy ? c.lastBy.split(' ')[0] + ': ' : '')}${esc(c.last)}</div></div><div class="muted" style="font-size:.75rem">${when(c.lastAt)}</div>${c.unread ? `<span class="nsdot">${c.unread}</span>` : ''}</div>`).join('')}`;
      host.querySelector('#cNew').onclick = compose;
      host.querySelectorAll('.nsr').forEach(r => r.onclick = () => thread(Number(r.dataset.id)));
    }
    async function compose() {
      if (!people) { try { people = await C('/people'); } catch (e) { alert(e.message); return; } }
      const P = people.people, admins = P.filter(p => p.role === 'platform_admin'), cons = P.filter(p => p.role === 'counsellor');
      host.innerHTML = `<button class="btn secondary" id="cBack" style="margin:0 0 .5rem">Back</button><label>To</label>
        <div style="display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.3rem">${people.canBroadcast ? '<button class="btn secondary cQ" data-q="counsellors" style="margin:0">All counsellors</button><button class="btn secondary cQ" data-q="admins" style="margin:0">All admins</button><button class="btn secondary cQ" data-q="everyone" style="margin:0">Everyone</button>' : '<button class="btn secondary cQ" data-q="admins" style="margin:0">All admins</button>'}<span class="muted" id="cQm"></span></div>
        <div style="max-height:150px;overflow:auto;border:1px solid var(--border);border-radius:8px;padding:.3rem .5rem">${P.map(p => `<label style="display:flex;gap:.5rem;align-items:center;font-weight:400;margin:.1rem 0"><input type="checkbox" class="cP" value="${p.id}" style="width:auto;margin:0"> ${esc(p.name)} <span class="muted">${p.role === 'platform_admin' ? 'admin' : 'counsellor'}</span></label>`).join('')}</div>
        <label>Message</label><textarea id="cMsg" rows="3" maxlength="4000"></textarea><div class="muted" id="cErr" style="color:#b91c1c"></div><button class="btn" id="cSend" style="margin-top:.4rem">Send</button>`;
      let quick = '';
      host.querySelector('#cBack').onclick = list;
      host.querySelectorAll('.cQ').forEach(b => b.onclick = () => { quick = b.dataset.q; host.querySelectorAll('.cP').forEach(x => x.checked = false); host.querySelector('#cQm').textContent = 'Sending to: ' + b.textContent + '. Each counsellor gets a private message.'; });
      host.querySelectorAll('.cP').forEach(x => x.onchange = () => { quick = ''; host.querySelector('#cQm').textContent = ''; });
      host.querySelector('#cSend').onclick = async () => { const to = quick || [...host.querySelectorAll('.cP:checked')].map(x => x.value); const b = { to, message: host.querySelector('#cMsg').value }; if (opt.leadKey) b.leadKey = opt.leadKey;
        try { const r = await C('/conversations', J('POST', b)); if (r.ids.length === 1) thread(r.first); else list(); refreshBadge(); } catch (e) { host.querySelector('#cErr').textContent = e.message; } };
    }
    async function thread(id) {
      stop(); openId = id;
      const paintT = async (keep) => {
        let r; try { r = await C('/conversations/' + id); } catch (e) { list(); return; }
        const box = host.querySelector('#cBox'), atEnd = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        const draft = host.querySelector('#cIn') ? host.querySelector('#cIn').value : '';
        host.innerHTML = `<div style="display:flex;gap:.5rem;align-items:center"><button class="btn secondary" id="cBack" style="margin:0">Back</button><b style="flex:1;min-width:0">${esc(label(r.conversation))}</b><button class="btn secondary" id="cClr" style="margin:0">Clear for me</button></div>
          <div id="cBox" style="max-height:340px;overflow:auto;display:flex;flex-direction:column;gap:.4rem;margin:.6rem 0">${r.messages.map(m => `<div style="align-self:${m.mine ? 'flex-end' : 'flex-start'};max-width:85%"><div class="muted" style="font-size:.72rem;text-align:${m.mine ? 'right' : 'left'}">${m.mine ? 'You' : esc(m.by)} · ${when(m.at)}</div><div class="nsb ${m.mine ? '' : 'o'}">${esc(m.body)}</div></div>`).join('') || '<p class="muted">Nothing here yet.</p>'}</div>
          <div style="display:flex;gap:.4rem"><textarea id="cIn" rows="2" maxlength="4000" placeholder="Write a reply" style="flex:1">${esc(draft)}</textarea><button class="btn" id="cSend" style="margin:0">Send</button></div><div class="muted" id="cErr" style="color:#b91c1c"></div>`;
        const nb = host.querySelector('#cBox'); if (atEnd || !keep) nb.scrollTop = nb.scrollHeight;
        host.querySelector('#cBack').onclick = list;
        host.querySelector('#cClr').onclick = async () => { if (!confirm('Clear this conversation for you? The other people keep it.')) return; await C('/conversations/' + id + '/clear', J('POST', {})); refreshBadge(); list(); };
        const send = async () => { const t = host.querySelector('#cIn').value.trim(); if (!t) return; try { await C('/conversations/' + id + '/messages', J('POST', { body: t })); host.querySelector('#cIn').value = ''; paintT(true); } catch (e) { host.querySelector('#cErr').textContent = e.message; } };
        host.querySelector('#cSend').onclick = send;
        host.querySelector('#cIn').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(); };
        refreshBadge();
      };
      await paintT(false);
      timer = setInterval(() => { if (!host.isConnected) return stop(); const ta = host.querySelector('#cIn'); if (ta && ta.value) return; paintT(true); }, 12000);
    }
    list();
    if (opt.openId) thread(opt.openId);
  }

  /* ---------- Messages tab and unread badge ---------- */
  let badgeT = null;
  async function refreshBadge() {
    try { const n = (await C('/unread')).unread, b = document.getElementById('navMsgBadge'); if (b) { b.textContent = n > 99 ? '99+' : n; b.style.display = n ? '' : 'none'; } } catch (e) { /* offline: leave as is */ }
  }
  function loadMessages() { const r = document.getElementById('msgRoot'); if (!r) return; r.innerHTML = sty + `<div class="card"><h2 style="margin-top:0">Messages</h2><p class="muted" style="margin-top:0">${isAdm() ? 'Write to one person or to a group. Conversations between admins are seen only by the admins in them.' : 'Write to the admins. Only admins and you can see your conversations.'}</p><div id="msgHost"></div></div>`; chatPanel(r.querySelector('#msgHost'), {}); }
  function boot() {
    let who = null; try { who = currentAdmin; } catch (e) { /* page script not ready yet */ }
    if (!who) return setTimeout(boot, 800);
    const nav = document.querySelector('nav');
    if (nav && !document.getElementById('navMessages')) {
      const b = document.createElement('button'); b.id = 'navMessages'; b.innerHTML = 'Messages <span id="navMsgBadge" class="nsdot" style="display:none;margin-left:.25rem"></span>'; b.onclick = () => showTab('messages');
      const home = nav.querySelector('#navLeads'); nav.insertBefore(b, home ? home.nextSibling : null);
      const main = document.querySelector('main'), s = document.createElement('section'); s.id = 'tab-messages'; s.innerHTML = '<div id="msgRoot"></div>'; main.appendChild(s);
      if (!document.getElementById('nsCrmNavStyle')) { const st = document.createElement('style'); st.id = 'nsCrmNavStyle'; st.textContent = '#navMessages{--nc:#E8A0B8;--nt:#FDEAF1} #tab-messages{--tint:#FDEFF4;--accent:#E8A0B8} .nsdot{background:var(--gold);color:#1f2937;border-radius:999px;font-size:.72rem;font-weight:700;min-width:1.2rem;text-align:center;padding:0 .35rem;display:inline-block}'; document.head.appendChild(st); }
    }
    refreshBadge(); if (!badgeT) badgeT = setInterval(refreshBadge, 20000);
  }
  window.NSCrm = { addLead, leadExtras, loadMessages, refreshBadge };
  setTimeout(boot, 800);
})();
