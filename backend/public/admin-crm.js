/* Build 23: features brought over from NS CRM. Added leads, extra contacts, timeline, priority, and staff chat.
   Loaded after admin-home.js. Uses its helpers through window.NSHome and the page's api(). Colours come from the page's own CSS variables. */
(function () {
  const H = window.NSHome; if (!H) return;
  const { esc, modal, M, J } = H, isAdm = () => H.isAdm();
  const C = (p, o) => api('/chat' + p, o);
  const when = v => { try { return new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  const SUBS = ['Defence Schools', 'Private Schools', 'Government Schools', 'Career Counselling - School', 'Foreign UG', 'Online - UG', 'Online - PG', 'Online MBA/ Ex-MBAs', 'Career Counselling - Professional', 'Transition Support'];
  const sty = `<style>.nsb{background:var(--primary);color:#fff;border-radius:12px;padding:.5rem .75rem;max-width:80%;white-space:pre-wrap;word-break:break-word}.nsb.o{background:#F1F3F9;color:#1f2937}
  .nsr{border-top:1px solid var(--border);padding:.5rem 0;cursor:pointer;display:flex;gap:.5rem;align-items:center}.nsr:hover{background:#F8F9FD}.nsdot{background:var(--gold);color:#1f2937;border-radius:999px;font-size:.72rem;font-weight:700;min-width:1.2rem;text-align:center;padding:0 .35rem}
  .tl{border-left:2px solid var(--border);margin-left:.4rem;padding-left:.8rem}.tl>div{position:relative;padding:.35rem 0}.tl>div:before{content:'';position:absolute;left:-1.05rem;top:.7rem;width:.55rem;height:.55rem;border-radius:50%;background:var(--gold)}</style>`;

  /* ---------- add / edit a lead (same fields and order as NS CRM) ---------- */
  const TYPES = [['Individual', 'Individual'], ['Institution', 'Institution'], ['Working Professionals', 'Working Professionals']];
  const PRI = ['Urgent', 'High', 'Medium', 'Low'];
  const opts = (arr, cur) => arr.map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const typeOpts = cur => TYPES.map(t => `<option value="${t[0]}" ${t[0] === cur ? 'selected' : ''}>${t[1]}</option>`).join('');
  const read = m => { const g = s => (m.querySelector(s) || {}).value || ''; return { leadType: g('#fT'), name: g('#fN'), school: g('#fSc'), subcategory: g('#fS'), priority: g('#fP'), mobile: g('#fM'), email: g('#fE'), location: g('#fL'), notes: g('#fNo'), contactPerson: g('#fCp'), designation: g('#fDe') }; };
  function addLead(done) {
    const staffSel = isAdm() ? `<label>Assign to</label><select id="fA"><option value="">Unassigned (pool)</option>${H.staff().map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>` : '';
    const m = modal(`<h2 style="margin-top:0">New Lead</h2><label>Lead type</label><select id="fT">${typeOpts('Individual')}</select>
      <label>Name</label><input id="fN" maxlength="160" placeholder="Full name"><label>School</label><input id="fSc" maxlength="160" placeholder="Current/most recent school">
      <label>Category</label><select id="fS">${opts(SUBS, 'Foreign UG')}</select><label>Priority</label><select id="fP">${opts(PRI, 'Medium')}</select>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem"><div><label>Mobile</label><input id="fM" maxlength="30"></div><div><label>Email</label><input id="fE" maxlength="200"></div></div>
      <label>Location</label><input id="fL" maxlength="160"><label>Initial notes</label><textarea id="fNo" rows="3" maxlength="2000"></textarea>${staffSel}
      <div class="muted" id="fErr" style="color:#b91c1c;margin-top:.4rem"></div><div style="display:flex;gap:.5rem;margin-top:.8rem;justify-content:flex-end"><button class="btn secondary" id="fX" style="margin:0">Cancel</button><button class="btn" id="fGo" style="margin:0">Create Lead</button></div>`);
    m.querySelector('#fX').onclick = () => m.remove();
    m.querySelector('#fGo').onclick = async () => { const b = read(m); const a = m.querySelector('#fA'); if (a) b.assignedTo = a.value || null;
      try { const r = await M('/leads', J('POST', b)); m.remove(); if (done) done(r.key); } catch (e) { m.querySelector('#fErr').textContent = e.message; } };
  }
  function editLead(d, reload) {
    const c = d.crm || {}, m = modal(`<h2 style="margin-top:0">Edit Details</h2><label>Lead type</label><select id="fT">${typeOpts(c.leadType)}</select>
      <label>Name</label><input id="fN" maxlength="160" value="${esc(d.name)}"><label>School</label><input id="fSc" maxlength="160" value="${esc(c.school || '')}">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem"><div><label>Contact person</label><input id="fCp" maxlength="120" value="${esc(c.contactPerson || '')}"></div><div><label>Designation</label><input id="fDe" maxlength="120" value="${esc(c.designation || '')}"></div>
      <div><label>Mobile</label><input id="fM" maxlength="30" value="${esc(d.contact || '')}"></div><div><label>Email</label><input id="fE" maxlength="200" value="${esc(d.email || '')}"></div></div>
      <label>Location</label><input id="fL" maxlength="160" value="${esc(c.location || '')}"><label>Notes</label><textarea id="fNo" rows="3" maxlength="2000">${esc((d.fields.find(f => f[0] === 'Lead notes') || [])[1] || '')}</textarea>
      <input type="hidden" id="fS" value="${esc(c.subcategory || '')}">
      <div class="muted" id="fErr" style="color:#b91c1c;margin-top:.4rem"></div><div style="display:flex;gap:.5rem;margin-top:.8rem;justify-content:flex-end"><button class="btn secondary" id="fX" style="margin:0">Cancel</button><button class="btn" id="fGo" style="margin:0">Save</button></div>`);
    m.querySelector('#fX').onclick = () => m.remove();
    m.querySelector('#fGo').onclick = async () => { try { await M('/leads/' + d.key + '/profile', J('PUT', read(m))); m.remove(); reload(); } catch (e) { m.querySelector('#fErr').textContent = e.message; } };
  }

  /* ---------- the lead page, arranged like NS CRM: header, tabs (Info, Timeline and comments, Emails sent, Appointments, Team chat) ---------- */
  const lastTab = {};
  const readFile = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok({ name: f.name, mime: f.type, data: String(r.result).split(',')[1] || '' }); r.onerror = no; r.readAsDataURL(f); });
  function leadExtras(host, d, reload) {
    const cards = [...host.querySelectorAll('.card')], hdr = cards[0]; if (!hdr || !hdr.querySelector('#lpBack')) return;
    const h3 = c => ((c.querySelector('h3') || {}).textContent || '').trim();
    const P = { info: [], time: [], hist: [], appt: [] };
    for (const c of cards.slice(1)) {
      if (c.parentElement.closest('.card')) continue;
      const t = h3(c);
      if (/^Log a communication/.test(t)) P.time.push(c); else if (/^Communication history/.test(t)) P.hist.push(c); else if (/^Calendar events/.test(t)) P.appt.push(c); else P.info.push(c);
    }
    P.info.sort((a, b) => (/^Contact and details/.test(h3(b)) ? 1 : 0) - (/^Contact and details/.test(h3(a)) ? 1 : 0));
    const tl = d.timeline || [], emails = (d.comms || []).filter(c => c.type === 'email'), evs = d.events || [];
    const cat = ((H.meta() || {}).categories || []).find(x => x.key === d.category);
    const typeLabel = d.crm ? d.crm.leadType : (cat ? cat.label : '');

    // header: sub-line, priority and the two shortcut buttons
    const top = document.createElement('div');
    top.innerHTML = `<div class="muted" style="margin-top:.45rem">${esc(typeLabel)}${d.assignedName ? ' · Assigned to ' + esc(d.assignedName) : ''}${d.createdAt ? ' · Added ' + esc(when(d.createdAt)) : ''}</div>
      <div style="display:flex;gap:.75rem;flex-wrap:wrap;align-items:flex-end;margin-top:.6rem"><div><label style="margin-top:0">Priority</label><select id="xPr" style="width:auto"><option value="">Not set</option>${PRI.map(p => `<option ${d.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
      <button class="btn secondary" id="xMsgB" style="margin:0">Message about this lead</button><button class="btn secondary" id="xApB" style="margin:0">Schedule appointment</button><span class="muted" id="xPrM"></span></div>`;
    hdr.appendChild(top);
    { const chip = hdr.querySelector('.chip'), sel = document.createElement('select'); sel.id = 'xCat'; sel.title = 'Category'; sel.style.cssText = 'width:auto;margin:0'; sel.innerHTML = `<option value="">No category</option>${SUBS.map(x => `<option ${x === (d.subcategory || (d.crm || {}).subcategory) ? 'selected' : ''}>${esc(x)}</option>`).join('')}`; if (chip) chip.after(sel); else hdr.querySelector('h2').after(sel); }

    // Info: edit button on the details card, category move, other contacts
    const det = P.info.find(c => /^Contact and details/.test(h3(c)));
    if (det && d.editable) { const b = document.createElement('button'); b.className = 'btn secondary'; b.id = 'xEd'; b.textContent = 'Edit details'; b.style.cssText = 'margin:0;float:right'; det.insertBefore(b, det.firstChild); }
    const extra = [];
    const oc = document.createElement('div'); oc.className = 'card';
    oc.innerHTML = `<h3 style="margin-top:0">Other contacts <span class="muted" style="font-weight:400">(${(d.contacts || []).length})</span></h3>
      ${(d.contacts || []).map(x => `<div style="border-top:1px solid var(--border);padding:.45rem 0;display:flex;gap:.5rem;align-items:center"><div style="flex:1"><b>${esc(x.name)}</b>${x.designation ? ' <span class="muted">' + esc(x.designation) + '</span>' : ''}<div class="muted" style="font-size:.82rem">${esc([x.phone, x.email].filter(Boolean).join(' · '))}</div></div><button class="btn secondary xDel" data-id="${x.id}" style="margin:0">Remove</button></div>`).join('') || '<p class="muted" style="margin-top:0">No other contacts yet, such as a principal, coordinator or parent.</p>'}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:.4rem;margin-top:.6rem"><input id="xcN" placeholder="Name" maxlength="120"><input id="xcD" placeholder="Designation" maxlength="120"><input id="xcP" placeholder="Phone" maxlength="30"><input id="xcE" placeholder="Email" maxlength="200"></div>
      <button class="btn secondary" id="xcAdd" style="margin-top:.5rem">Add contact</button> <span class="muted" id="xcM" style="color:#b91c1c"></span>`;
    extra.push(oc);
    const at = P.info.findIndex(c => /^Plan and notes/.test(h3(c))); P.info.splice(at < 0 ? P.info.length : at, 0, ...extra);

    // Timeline and comments
    const cm = document.createElement('div'); cm.className = 'card';
    cm.innerHTML = `<h3 style="margin-top:0">Add a comment</h3><textarea id="xCm" rows="2" maxlength="1500" placeholder="Write a comment about this lead"></textarea><button class="btn" id="xCmGo" style="margin-top:.5rem">Post comment</button> <span class="muted" id="xCmM" style="color:#b91c1c"></span>`;
    const tc = document.createElement('div'); tc.className = 'card';
    tc.innerHTML = `<h3 style="margin-top:0">Timeline <span class="muted" style="font-weight:400">(${tl.length})</span></h3>${tl.length ? `<div class="tl">${tl.slice(0, 80).map(x => `<div><div style="font-weight:600">${esc(x.title)}</div><div class="muted" style="font-size:.78rem">${when(x.at)}${x.by ? ' · ' + esc(x.by) : ''}</div>${x.text ? `<div style="font-size:.85rem;white-space:pre-wrap">${esc(x.text)}</div>` : ''}</div>`).join('')}</div>` : '<p class="muted" style="margin-top:0">Stage changes, hand-overs, comments, calls, emails and events appear here.</p>'}`;
    const hd = document.createElement('details'); hd.className = 'card'; hd.innerHTML = `<summary class="muted" style="cursor:pointer">Full communication log (${(d.comms || []).length})</summary>`; P.hist.forEach(c => { c.style.margin = '.6rem 0 0'; c.style.boxShadow = 'none'; hd.appendChild(c); });

    // Emails: compose here (no pop-up) and the list of what was sent
    const people = [{ label: d.name + ' (primary)', email: d.email || '', def: 'to' }, ...(d.contacts || []).filter(x => x.email).map(x => ({ label: x.name + (x.designation ? ', ' + x.designation : ''), email: x.email, def: '' }))];
    const first = String(d.name || '').split(/\s+/)[0], me = (typeof currentAdmin !== 'undefined' && currentAdmin && (currentAdmin.fullName || currentAdmin.full_name)) || 'NavaSetu team';
    const ec = document.createElement('div'); ec.className = 'card';
    ec.innerHTML = `<h3 style="margin-top:0">Send email</h3>${d.mail ? '' : '<div style="background:#FEF3C7;border:1px solid #FDE68A;border-radius:8px;padding:.6rem;font-size:.85rem;margin-bottom:.5rem">Email sending is not set up yet. Ask your admin to add the Gmail connection in Railway. You can still log the email below.</div>'}
      <div class="muted" style="margin-bottom:.3rem">Replies go to the shared NavaSetu address.</div><label style="margin-top:0">Recipients</label>
      ${people.map((p, i) => `<div style="display:flex;gap:.5rem;align-items:center;border-top:1px solid var(--border);padding:.3rem 0"><div style="flex:1;min-width:0">${esc(p.label)} <span class="muted">${esc(p.email || 'no email on file')}</span></div><select class="xRc" data-i="${i}" style="width:auto" ${p.email ? '' : 'disabled'}><option value="to" ${p.def === 'to' && p.email ? 'selected' : ''}>To</option><option value="cc">Cc</option><option value="bcc">Bcc</option><option value="" ${p.def === 'to' && p.email ? '' : 'selected'}>Do not send</option></select></div>`).join('')}
      <input id="xEx" placeholder="Another address (optional)" maxlength="200" style="margin-top:.4rem">
      <label>Subject</label><input id="xSu" maxlength="200" value="Following up, ${esc(d.name)}"><label>Message</label><textarea id="xBo" rows="8" placeholder="Write your message">Dear ${esc(first)},\n\n\n\nWarm regards,\n${esc(me)}\nNavaSetu Initiatives</textarea>
      <label>Attachments <span class="muted">(optional)</span></label><div id="xLib" class="muted">Loading the resource library…</div>
      <input type="file" id="xFi" multiple accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.txt" style="margin-top:.4rem">
      <div class="muted" id="xEm" style="color:#b91c1c;margin-top:.4rem"></div><div style="display:flex;gap:.5rem;margin-top:.6rem;flex-wrap:wrap"><button class="btn" id="xSend" style="margin:0">Send from NavaSetu</button><button class="btn secondary" id="xLog" style="margin:0">Only log it</button></div>`;
    const el = document.createElement('div'); el.className = 'card';
    el.innerHTML = `<h3 style="margin-top:0">Emails sent <span class="muted" style="font-weight:400">(${emails.length})</span></h3>${emails.length ? emails.map(x => `<details style="border-top:1px solid var(--border);padding:.4rem 0"><summary style="cursor:pointer"><b>${esc(String(x.summary || '').replace(/^Email:\s*/, ''))}</b> <span class="muted" style="font-size:.78rem">${when(x.created_at)}${x.created_by_name ? ' · ' + esc(x.created_by_name) : ''}</span></summary><div style="white-space:pre-wrap;font-size:.88rem;margin-top:.3rem">${esc(x.body || '')}</div></details>`).join('') : '<p class="muted" style="margin-top:0">No emails sent from here yet.</p>'}`;

    // chat
    const ch = document.createElement('div'); ch.className = 'card'; ch.innerHTML = '<h3 style="margin-top:0">Team chat on this lead</h3><div id="xChat"></div>';

    // Assessment: issue a Client ID for the NavaSetu assessment dashboard (the dashboard link comes later)
    const as = document.createElement('div'); as.className = 'card';
    const ids = d.assessIds || [];
    as.innerHTML = `<h3 style="margin-top:0">Career assessment</h3><p class="muted" style="margin-top:0">Issue a Client ID for this person and use only that ID in the NavaSetu assessment dashboard. Name and contact details stay here.</p>
      <label style="margin-top:0">Class / career stage</label><div style="display:flex;gap:.5rem;flex-wrap:wrap"><select id="xAs" style="flex:1;min-width:14rem"><option value="">Choose class / career stage…</option>${(d.assessOptions || []).map(o => `<option value="${esc(o.code)}">${esc(o.label)}</option>`).join('')}</select><button class="btn" id="xAsGo" style="margin:0">Generate Client ID</button></div><div class="muted" id="xAsM" style="margin-top:.4rem;color:#b91c1c"></div>`;
    const al = document.createElement('div'); al.className = 'card';
    al.innerHTML = `<h3 style="margin-top:0">Client IDs <span class="muted" style="font-weight:400">(${ids.length})</span></h3>${ids.length ? ids.map(x => `<div style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;border-top:1px solid var(--border);padding:.5rem 0"><div style="flex:1;min-width:12rem"><div style="font-size:1.1rem;font-weight:700">${esc(x.client_id)}</div><div class="muted" style="font-size:.82rem">${esc(x.stage_label || '')} · issued ${when(x.created_at)}${x.issued_by_name ? ' by ' + esc(x.issued_by_name) : ''}</div></div><button class="btn secondary xAsCp" data-c="${esc(x.client_id)}" style="margin:0">Copy ID</button><select class="xAsSt" data-id="${x.id}" style="width:auto">${(d.assessStatuses || []).map(t => `<option ${t === x.status ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`).join('') : '<p class="muted" style="margin:0">No Client ID issued yet.</p>'}`;

    // assemble
    const tabs = [['info', 'Info', P.info], ['time', `Timeline &amp; comments (${tl.length})`, [cm, tc, ...P.time, hd]], ['mail', `Emails sent (${emails.length})`, [ec, el]], ['appt', `Appointments (${evs.length})`, P.appt], ['assess', `Assessment${ids.length ? ' (' + ids.length + ')' : ''}`, [as, al]], ['chat', 'Team chat', [ch]]];
    const bar = document.createElement('div'); bar.style.cssText = 'display:flex;gap:.25rem;flex-wrap:wrap;border-bottom:1px solid var(--border);margin:1rem 0 .8rem';
    bar.innerHTML = sty + tabs.map(t => `<button class="xTab" data-t="${t[0]}" style="background:none;border:0;border-bottom:3px solid transparent;border-radius:0;padding:.55rem .9rem;cursor:pointer;color:#6B7280;font-weight:600;font:inherit;font-weight:600">${t[1]}</button>`).join('');
    const panes = {}; tabs.forEach(t => { const p = document.createElement('div'); p.style.display = 'none'; t[2].forEach(c => p.appendChild(c)); panes[t[0]] = p; });
    [...host.children].forEach(c => { if (c !== hdr && c.tagName !== 'STYLE') c.remove(); });
    host.appendChild(bar); tabs.forEach(t => host.appendChild(panes[t[0]]));
    const $ = s => host.querySelector(s);
    const show = n => { Object.keys(panes).forEach(k => { panes[k].style.display = k === n ? '' : 'none'; }); host.querySelectorAll('.xTab').forEach(b => { const on = b.dataset.t === n; b.style.borderBottomColor = on ? 'var(--gold)' : 'transparent'; b.style.color = on ? 'var(--primary)' : '#6B7280'; }); lastTab[d.key] = n; };
    host.querySelectorAll('.xTab').forEach(b => b.onclick = () => show(b.dataset.t));
    const chatHost = $('#xChat'); let chatOn = false; const startChat = () => { if (!chatOn) { chatOn = true; chatPanel(chatHost, { leadKey: d.key }); } };
    host.querySelector('[data-t="chat"]').addEventListener('click', startChat);
    $('#xMsgB').onclick = () => { show('chat'); startChat(); }; $('#xApB').onclick = () => { show('appt'); const t = $('#evT'); if (t) t.focus(); };
    const lm = $('#lpMail'); if (lm) lm.onclick = () => { show('mail'); const s = $('#xBo'); if (s) s.focus(); };
    show(lastTab[d.key] || 'info'); if (lastTab[d.key] === 'chat') startChat();

    // wiring
    $('#xAsGo').onclick = async () => { const v = $('#xAs').value; if (!v) { $('#xAsM').textContent = 'Choose a class or career stage first.'; return; } try { await M('/leads/' + d.key + '/assessment-ids', J('POST', { stage: v })); lastTab[d.key] = 'assess'; reload(); } catch (e) { $('#xAsM').textContent = e.message; } };
    host.querySelectorAll('.xAsCp').forEach(b => b.onclick = () => { try { navigator.clipboard.writeText(b.dataset.c); b.textContent = 'Copied'; } catch (e) { b.textContent = b.dataset.c; } });
    host.querySelectorAll('.xAsSt').forEach(sel => sel.onchange = async () => { try { await M('/leads/' + d.key + '/assessment-ids/' + sel.dataset.id, J('PUT', { status: sel.value })); } catch (e) { alert(e.message); reload(); } });
    $('#xPr').onchange = async () => { try { await M('/leads/' + d.key + '/priority', J('PUT', { priority: $('#xPr').value })); $('#xPrM').textContent = 'Saved.'; } catch (e) { $('#xPrM').textContent = e.message; } };
    if ($('#xEd')) $('#xEd').onclick = () => editLead(d, reload);
    $('#xCat').onchange = async () => { try { await M('/leads/' + d.key + '/category', J('PUT', { subcategory: $('#xCat').value })); $('#xPrM').textContent = 'Category saved.'; } catch (e) { alert(e.message); reload(); } };
    $('#xcAdd').onclick = async () => { try { await M('/leads/' + d.key + '/contacts', J('POST', { name: $('#xcN').value, designation: $('#xcD').value, phone: $('#xcP').value, email: $('#xcE').value })); reload(); } catch (e) { $('#xcM').textContent = e.message; } };
    host.querySelectorAll('.xDel').forEach(b => b.onclick = async () => { try { await M('/leads/' + d.key + '/contacts/' + b.dataset.id, { method: 'DELETE' }); reload(); } catch (e) { alert(e.message); } });
    $('#xCmGo').onclick = async () => { const t = $('#xCm').value.trim(); if (!t) return; try { await M('/leads/' + d.key + '/comms', J('POST', { type: 'note', direction: 'out', summary: t.slice(0, 80), body: t })); reload(); } catch (e) { $('#xCmM').textContent = e.message; } };
    M('/mail/attachments').then(r => { const f = r.files || []; $('#xLib').innerHTML = f.length ? f.map(x => `<label style="display:flex;gap:.5rem;align-items:center;font-weight:400;margin:.15rem 0"><input type="checkbox" class="xA" value="${x.id}" style="width:auto;margin:0"> ${esc(x.title || x.name)} <span class="muted">(${x.size ? Math.max(1, Math.round(x.size / 1024)) + ' KB' : ''})</span></label>`).join('') : 'No files in the resource library yet. You can still choose files from your computer below.'; }).catch(() => { $('#xLib').textContent = ''; });
    const recips = () => { const o = { to: [], cc: [], bcc: [] }; host.querySelectorAll('.xRc').forEach(s => { if (s.value) o[s.value].push(people[Number(s.dataset.i)].email); }); const ex = $('#xEx').value.trim(); if (ex) o.to.push(...ex.split(/[,;\s]+/).filter(Boolean)); return o; };
    $('#xSend').onclick = async () => { const e = $('#xEm'); e.textContent = ''; const r = recips(); if (!r.to.length) { e.textContent = 'Choose at least one recipient under To.'; return; }
      $('#xSend').disabled = true; try {
        const files = [...$('#xFi').files]; if (files.some(f => f.size > 5 * 1024 * 1024)) throw new Error('Each file must be under 5 MB.');
        const uploads = await Promise.all(files.map(readFile));
        await M('/leads/' + d.key + '/email', J('POST', { to: r.to, cc: r.cc, bcc: r.bcc, subject: $('#xSu').value, body: $('#xBo').value, attachmentIds: [...host.querySelectorAll('.xA:checked')].map(x => Number(x.value)), uploads })); lastTab[d.key] = 'mail'; reload();
      } catch (x) { e.textContent = x.message; $('#xSend').disabled = false; } };
    $('#xLog').onclick = async () => { const r = recips(); try { await M('/leads/' + d.key + '/comms', J('POST', { type: 'email', direction: 'out', summary: 'Email: ' + ($('#xSu').value || '(no subject)'), body: 'To: ' + r.to.join(', ') + '\n\n' + $('#xBo').value })); lastTab[d.key] = 'mail'; reload(); } catch (x) { $('#xEm').textContent = x.message; } };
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
  window.NSCrm = { SUBS, addLead, leadExtras, loadMessages, refreshBadge };
  setTimeout(boot, 800);
})();
