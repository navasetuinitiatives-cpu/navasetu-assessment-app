/* Admin extras: WhatsApp message templates, the composer, and the School Leads mini-CRM.
   Loaded by admin.html after admin-home.js. Uses its globals: api(), token, currentAdmin, permDelete(), showTab(). */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isAdm = () => currentAdmin && currentAdmin.role === 'platform_admin';
  const O = (p, o) => api('/ops' + p, o);
  const J = (m, b) => ({ method: m, body: JSON.stringify(b) });
  const SLOTS = ['9:00 am - 10:00 am', '10:00 am - 11:00 am', '11:00 am - 12:00 noon', '12:00 noon - 1:00 pm', '2:00 pm - 3:00 pm', '3:00 pm - 4:00 pm', '4:00 pm - 5:00 pm', '5:00 pm - 6:00 pm', '6:00 pm - 7:00 pm', '7:00 pm - 8:00 pm'];
  const GROUP = { '810': 'Classes VIII-X', '1112': 'Classes XI-XII', all: 'All classes' };
  const SCOL = { new: ['#DBEAFE', '#1E3A8A'], contacted: ['#FEF3C7', '#92400E'], meeting: ['#E9D5FF', '#6B21A8'], proposal: ['#FFE4C7', '#9A3412'], won: ['#D1FAE5', '#065F46'], lost: ['#FCE7E9', '#9F1239'] };
  const CSS = `<style>
  .ops .row{display:flex;gap:.6rem;flex-wrap:wrap;align-items:flex-end}.ops .row label{margin-top:0}.ops input,.ops select{width:auto;min-width:140px}
  .ops .chip{border-radius:999px;padding:.12rem .6rem;font-size:.72rem;font-weight:600;white-space:nowrap;display:inline-block}
  .ops .tc{border:1px solid var(--border);border-radius:12px;padding:.9rem;background:#fff;margin-bottom:.7rem}.ops .tc pre{white-space:pre-wrap;font:inherit;margin:.4rem 0 .6rem;color:#4B5563;max-height:6.2em;overflow:hidden}
  .ops .scroll{overflow:auto;border:1px solid var(--border);border-radius:8px}.ops .scroll th{background:#f9fafb;position:sticky;top:0}
  .ops .pill{border:1px solid var(--border);background:#fff;border-radius:999px;padding:.3rem .8rem;font-size:.82rem;cursor:pointer;margin:0}.ops .pill.on{background:var(--primary);color:#fff;border-color:var(--primary)}
  .nsmd{position:fixed;inset:0;background:rgba(10,14,39,.55);z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:3vh 1rem;overflow:auto}.nsmd>div{background:#fff;border-radius:14px;padding:1.25rem;width:100%;max-width:var(--w,640px)}
  .nsmd label{display:block;font-size:.8rem;margin:.55rem 0 .2rem}.nsmd input,.nsmd select,.nsmd textarea{width:100%}
  </style>`;
  function modal(html, w) { const m = document.createElement('div'); m.className = 'nsmd'; m.innerHTML = `<div style="--w:${w || 640}px">${html}</div>`; m.firstChild.style.maxWidth = (w || 640) + 'px'; document.body.appendChild(m); m.addEventListener('mousedown', e => { if (e.target === m && !m.dataset.keep) { /* click outside keeps it open on purpose */ } }); return m; }
  const fmtDate = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const tel = v => String(v || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').slice(-10);
  const toast = (t, bad) => { const b = document.createElement('div'); b.setAttribute('role', 'status'); b.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:10001;padding:11px 18px;border-radius:12px;font:600 .92rem Inter,system-ui,sans-serif;color:#fff;background:' + (bad ? '#B3261E' : '#1E7A4A') + ';box-shadow:0 8px 26px rgba(20,30,70,.28)'; b.textContent = (bad ? '' : '✓ ') + t; document.body.appendChild(b); setTimeout(() => b.remove(), 2600); };
  let TPL = null;
  const loadTpl = async force => { if (!TPL || force) TPL = (await O('/templates')).templates; return TPL; };
  const keysIn = body => [...new Set((String(body).match(/\{(\w+)\}/g) || []).map(x => x.slice(1, -1)))];
  const fill = (body, v) => String(body).replace(/\{(\w+)\}/g, (m, k) => (v[k] != null && String(v[k]).trim() !== '' ? v[k] : m));

  /* ---------------- composer: pick a template, the blanks fill themselves, open in WhatsApp or copy ---------------- */
  const LABEL = { parent: 'Parent name', child: 'Child name', class: 'Class', code: 'Access code', student_id: 'Student ID', plan: 'Plan', amount: 'Amount', date: 'Date', slot: 'Time slot', meet_link: 'Meeting link', assessment_link: 'Assessment link', contact: 'Contact person', school: 'School', classes: 'Classes', link: 'Student link', links: 'Class-wise links', done: 'Completed so far', total: 'Total students' };
  async function compose(o) {
    o = o || {}; const cat = o.category === 'school' ? 'school' : 'parent', ctx = { ...(o.ctx || {}) };
    let list; try { list = (await loadTpl()).filter(t => t.category === cat); } catch (e) { return alert(e.message); }
    if (!list.length) return alert('No templates yet. An admin can add them under Templates.');
    const me = (currentAdmin && (currentAdmin.fullName || currentAdmin.full_name)) || 'NavaSetu team';
    const st = { vals: { counsellor: me, assessment_link: location.origin + '/career.html', ...ctx }, phone: tel(ctx.mobile || ctx.phone), leadKey: ctx.leadKey || '' };
    const m = modal(`<div style="display:flex;align-items:center;gap:.5rem"><h2 style="margin:0;flex:1">WhatsApp message</h2><button class="btn secondary" id="cpX" style="margin:0">Close</button></div>
      <div id="cpWho"></div><label>Template</label><select id="cpT">${list.map(t => `<option value="${t.id}">${esc(t.title)}${t.classGroup !== 'all' ? ' (' + GROUP[t.classGroup] + ')' : ''}</option>`).join('')}</select>
      <div id="cpF" style="display:grid;grid-template-columns:1fr 1fr;gap:.2rem .7rem"></div>
      <label>Message (you can still edit it here)</label><textarea id="cpP" rows="12"></textarea>
      <label>Send to (10-digit WhatsApp number)</label><input id="cpN" inputmode="numeric" maxlength="10" value="${esc(st.phone)}" placeholder="optional, you can also pick the chat in WhatsApp">
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.9rem"><button class="btn" id="cpGo" style="margin:0;background:#1E8F4E">Open in WhatsApp</button><button class="btn secondary" id="cpCp" style="margin:0">Copy</button></div><div class="muted" id="cpM" style="margin-top:.5rem;font-size:.8rem"></div>`, 720);
    const $ = s => m.querySelector(s);
    const pre = o.pick && list.find(t => t.title === o.pick); if (pre) $('#cpT').value = String(pre.id);
    $('#cpX').onclick = () => m.remove();
    const cur = () => list.find(t => String(t.id) === $('#cpT').value);
    const preview = () => { $('#cpP').value = fill(cur().body, st.vals); };
    const who = async () => {
      if (cat === 'parent' && !st.vals.child) {
        $('#cpWho').innerHTML = `<label>Find the student or parent</label><input id="cpQ" placeholder="Type a name or number"><div id="cpR"></div>`;
        let tm; $('#cpQ').oninput = () => { clearTimeout(tm); tm = setTimeout(async () => { const q = $('#cpQ').value.trim(); if (q.length < 2) { $('#cpR').innerHTML = ''; return; } try { const r = await api('/master/leads?q=' + encodeURIComponent(q)); $('#cpR').innerHTML = r.leads.slice(0, 6).map(l => `<div class="cpl" data-k="${esc(l.key)}" style="border:1px solid var(--border);border-radius:8px;padding:.35rem .6rem;margin-top:.3rem;cursor:pointer"><b>${esc(l.name)}</b> <span class="muted">${esc(l.sub)} · ${esc(l.contact)}</span></div>`).join('') || '<div class="muted">No match.</div>';
          m.querySelectorAll('.cpl').forEach(d => d.onclick = () => { const l = r.leads.find(x => x.key === d.dataset.k); Object.assign(st.vals, { child: l.name, parent: l.parent || '', class: (l.classLabel || '').split('-')[0] || st.vals.class || '' }); st.phone = tel(l.contact); st.leadKey = l.key; $('#cpN').value = st.phone; $('#cpWho').innerHTML = `<p class="muted" style="margin:.3rem 0">For <b>${esc(l.name)}</b></p>`; draw(); }); } catch (e) { /* ignore */ } }, 250); };
      } else if (cat === 'parent') $('#cpWho').innerHTML = `<p class="muted" style="margin:.3rem 0">For <b>${esc(st.vals.child)}</b></p>`;
      if (cat === 'school' && !st.vals.contact && ctx.schoolId) { try { const r = await O('/school-leads?schoolId=' + ctx.schoolId); const l = r.leads[0]; if (l) { st.vals.contact = l.contact || ''; st.phone = tel(l.whatsapp || l.phone); $('#cpN').value = st.phone; draw(); } } catch (e) { /* optional */ } }
    };
    const draw = () => {
      const keys = keysIn(cur().body).filter(k => !['counsellor'].includes(k));
      $('#cpF').innerHTML = keys.map(k => { const v = st.vals[k] || '';
        const inp = k === 'slot' ? `<select data-k="${k}"><option value="">Choose</option>${SLOTS.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('')}</select>` : k === 'date' ? `<input type="date" data-k="${k}" data-d="1" value="${esc(st.dateIso || '')}">` : k === 'links' ? `<textarea rows="3" data-k="${k}">${esc(v)}</textarea>` : `<input data-k="${k}" value="${esc(v)}">`;
        return `<div style="${k === 'links' ? 'grid-column:1/-1' : ''}"><label>${LABEL[k] || k}</label>${inp}</div>`; }).join('');
      m.querySelectorAll('#cpF [data-k]').forEach(i => i.oninput = i.onchange = () => { if (i.dataset.d) { st.dateIso = i.value; st.vals.date = fmtDate(i.value); } else st.vals[i.dataset.k] = i.value; preview(); });
      preview();
    };
    $('#cpT').onchange = draw; await who(); draw();
    $('#cpN').oninput = () => { st.phone = tel($('#cpN').value); };
    $('#cpCp').onclick = async () => { try { await navigator.clipboard.writeText($('#cpP').value); $('#cpM').textContent = 'Copied. Paste it into WhatsApp.'; toast('Message copied'); } catch (e) { $('#cpP').select(); $('#cpM').textContent = 'Select the text and copy it.'; } };
    $('#cpGo').onclick = async () => {
      const text = $('#cpP').value, left = (text.match(/\{\w+\}/g) || []);
      if (left.length && !confirm('These blanks are still empty: ' + [...new Set(left)].join(', ') + '.\n\nOpen WhatsApp anyway?')) return;
      const p = tel($('#cpN').value); window.open('https://wa.me/' + (p.length === 10 ? '91' + p : '') + '?text=' + encodeURIComponent(text), '_blank');
      if (st.leadKey) { try { await api('/master/leads/' + st.leadKey + '/comms', J('POST', { type: 'whatsapp', direction: 'out', summary: 'WhatsApp: ' + cur().title, body: text })); } catch (e) { /* logging is best effort */ } }
      if (o.onSent) o.onSent(); toast('Opened in WhatsApp. Press send there.');
    };
  }

  /* ---------------- Templates tab ---------------- */
  const tf = { cat: '', grp: '' };
  async function loadTemplates() {
    const host = document.getElementById('templatesRoot'); host.innerHTML = '<p class="muted">Loading…</p>';
    let list; try { list = await loadTpl(true); } catch (e) { host.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
    const rows = list.filter(t => (!tf.cat || t.category === tf.cat) && (!tf.grp || t.classGroup === tf.grp || t.classGroup === 'all'));
    host.innerHTML = CSS + `<div class="ops"><div class="card"><div style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap"><h2 style="margin:0;flex:1">WhatsApp message templates</h2>${isAdm() ? '<button class="btn" id="tpNew" style="margin:0">+ New template</button>' : ''}</div>
      <p class="muted" style="margin:.4rem 0 .7rem">Pick a template, the blanks fill from the student's or school's record, then open it in WhatsApp or copy it. Nothing is sent automatically. ${isAdm() ? 'Admins can edit or add templates; counsellors use them.' : ''}</p>
      <div class="row"><button class="pill ${!tf.cat ? 'on' : ''}" data-c="">All</button><button class="pill ${tf.cat === 'parent' ? 'on' : ''}" data-c="parent">Parents</button><button class="pill ${tf.cat === 'school' ? 'on' : ''}" data-c="school">Schools</button>
      <select id="tpG"><option value="">Any class group</option><option value="810" ${tf.grp === '810' ? 'selected' : ''}>Classes VIII-X</option><option value="1112" ${tf.grp === '1112' ? 'selected' : ''}>Classes XI-XII</option></select></div></div>
      ${rows.map(t => `<div class="tc" data-id="${t.id}"><div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap"><b style="flex:1">${esc(t.title)}</b><span class="chip" style="background:#EEF1FB;color:#1E2A78">${t.category === 'school' ? 'School' : 'Parent'}</span><span class="chip" style="background:#FEF3C7;color:#92400E">${GROUP[t.classGroup]}</span></div><pre>${esc(t.body)}</pre>
        <button class="btn tpUse" style="margin:0">Use</button> ${isAdm() ? '<button class="btn secondary tpEdit" style="margin:0">Edit</button> <button class="btn secondary danger tpDel" style="margin:0">Delete</button>' : ''}</div>`).join('') || '<div class="card muted">No templates match.</div>'}</div>`;
    host.querySelectorAll('.pill').forEach(b => b.onclick = () => { tf.cat = b.dataset.c; loadTemplates(); });
    host.querySelector('#tpG').onchange = e => { tf.grp = e.target.value; loadTemplates(); };
    host.querySelectorAll('.tpUse').forEach(b => b.onclick = () => { const t = list.find(x => String(x.id) === b.closest('.tc').dataset.id); compose({ category: t.category, pick: t.title }); });
    host.querySelectorAll('.tpEdit').forEach(b => b.onclick = () => editTpl(list.find(x => String(x.id) === b.closest('.tc').dataset.id)));
    host.querySelectorAll('.tpDel').forEach(b => b.onclick = async () => { const t = list.find(x => String(x.id) === b.closest('.tc').dataset.id); try { if (await permDelete('/ops/templates/' + t.id, 'Delete the template "' + t.title + '"?')) { toast('Deleted'); loadTemplates(); } } catch (e) { alert(e.message); } });
    if (host.querySelector('#tpNew')) host.querySelector('#tpNew').onclick = () => editTpl(null);
  }
  function editTpl(t) {
    const m = modal(`<h2 style="margin-top:0">${t ? 'Edit template' : 'New template'}</h2><label>Title</label><input id="teT" maxlength="120" value="${esc(t ? t.title : '')}">
      <div style="display:grid;grid-template-columns:1fr 1fr 90px;gap:.6rem"><div><label>For</label><select id="teC"><option value="parent" ${t && t.category === 'parent' ? 'selected' : ''}>Parents</option><option value="school" ${t && t.category === 'school' ? 'selected' : ''}>Schools</option></select></div><div><label>Class group</label><select id="teG"><option value="all">All classes</option><option value="810" ${t && t.classGroup === '810' ? 'selected' : ''}>Classes VIII-X</option><option value="1112" ${t && t.classGroup === '1112' ? 'selected' : ''}>Classes XI-XII</option></select></div><div><label>Order</label><input id="teO" type="number" value="${t ? t.order : 100}"></div></div>
      <label>Message text</label><textarea id="teB" rows="14">${esc(t ? t.body : '')}</textarea>
      <p class="muted" style="font-size:.78rem;margin:.3rem 0">Blanks that fill automatically: {parent} {child} {class} {code} {date} {slot} {meet_link} {counsellor} {assessment_link} {student_id}. For schools: {school} {contact} {classes} {link} {links} {done} {total}. Use *text* for bold in WhatsApp.</p>
      <div id="teE" style="color:#b91c1c;font-size:.85rem"></div><div style="display:flex;gap:.5rem;margin-top:.6rem"><button class="btn" id="teS" style="margin:0">Save</button><button class="btn secondary" id="teX" style="margin:0">Cancel</button></div>`, 720);
    const $ = s => m.querySelector(s); $('#teX').onclick = () => m.remove();
    $('#teS').onclick = async () => { try { const b = { title: $('#teT').value, category: $('#teC').value, classGroup: $('#teG').value, body: $('#teB').value, order: $('#teO').value }; await (t ? O('/templates/' + t.id, J('PUT', b)) : O('/templates', J('POST', b))); m.remove(); toast('Template saved'); loadTemplates(); } catch (e) { $('#teE').textContent = e.message; } };
  }

  /* ---------------- School leads ---------------- */
  const sf = { status: '', q: '', due: false, counsellor: '' };
  let staffCache = null;
  const staffList = async () => { if (staffCache) return staffCache; try { staffCache = isAdm() ? (await api('/master/staff')).staff : []; } catch (e) { staffCache = []; } return staffCache; };
  const stSel = (cur, attrs, sts) => `<select class="slSt" ${attrs} style="background:${(SCOL[cur] || SCOL.new)[0]};color:${(SCOL[cur] || SCOL.new)[1]};font-weight:600;border-radius:999px;border:0;padding:.25rem .5rem">${sts.map(s => `<option value="${s.key}" ${s.key === cur ? 'selected' : ''}>${s.label}</option>`).join('')}</select>`;
  async function schoolLeads(host) {
    const q = new URLSearchParams(); if (sf.status) q.set('status', sf.status); if (sf.counsellor) q.set('counsellor', sf.counsellor);
    const [d, staff] = await Promise.all([O('/school-leads?' + q), staffList()]);
    let rows = d.leads; const t = sf.q.toLowerCase().trim();
    if (t) rows = rows.filter(r => [r.school, r.city, r.contact, r.phone].some(x => String(x || '').toLowerCase().includes(t)));
    if (sf.due) rows = rows.filter(r => r.due);
    host.innerHTML = CSS + `<div class="ops"><div class="card"><div style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap"><h2 style="margin:0;flex:1">School leads</h2><button class="btn" id="slAdd" style="margin:0">+ Add school lead</button>${isAdm() ? '<button class="btn secondary" id="slImp" style="margin:0">Import CSV</button>' : ''}</div>
      <p class="muted" style="margin:.4rem 0 .7rem">Heads of institutions and contact persons we are connecting with. ${isAdm() ? 'You see all school leads.' : 'You see the school leads assigned to you.'} Mark a lead Won to set the school up for the Career Discovery activity.</p>
      <div class="row"><select id="slS"><option value="">All statuses</option>${d.statuses.map(s => `<option value="${s.key}" ${sf.status === s.key ? 'selected' : ''}>${s.label} (${d.counts[s.key] || 0})</option>`).join('')}</select>
      ${isAdm() ? `<select id="slC"><option value="">All counsellors</option>${staff.map(u => `<option value="${u.id}" ${sf.counsellor === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : ''}
      <input id="slQ" placeholder="Search school, city, person, phone" value="${esc(sf.q)}" style="min-width:230px"><button class="pill ${sf.due ? 'on' : ''}" id="slDue">Follow-ups due${d.dueCount ? ' (' + d.dueCount + ')' : ''}</button></div></div>
      <div class="card"><div class="scroll"><table><thead><tr><th>School</th><th>Contact person</th><th>Phone</th><th>Status</th><th>Next follow-up</th>${isAdm() ? '<th>Counsellor</th>' : ''}<th></th></tr></thead><tbody>
      ${rows.map(r => `<tr data-id="${r.id}"><td><b>${esc(r.school)}</b><div class="muted">${esc([r.city, r.state, r.board].filter(Boolean).join(' · '))}</div></td><td>${esc(r.contact)}<div class="muted">${esc(r.designation)}</div></td><td>${r.phone ? `<a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>` : ''}${tel(r.whatsapp) ? ` <a href="https://wa.me/91${tel(r.whatsapp)}" target="_blank" title="WhatsApp">💬</a>` : ''}</td><td>${stSel(r.status, 'data-id="' + r.id + '"', d.statuses)}</td><td style="${r.due ? 'color:#b91c1c;font-weight:600' : ''}">${r.nextFollowUp ? fmtDate(r.nextFollowUp) : '<span class="muted">-</span>'}${r.due ? ' (due)' : ''}</td>${isAdm() ? `<td><select class="slAs" data-id="${r.id}"><option value="">Unassigned</option>${staff.map(u => `<option value="${u.id}" ${u.id === r.assignedTo ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></td>` : ''}<td><button class="btn secondary slOpen" style="margin:0">Open</button></td></tr>`).join('') || `<tr><td colspan="7" class="muted">No school leads here yet. Add one with the button above${isAdm() ? ', or import a CSV' : ''}.</td></tr>`}</tbody></table></div></div></div>`;
    const again = () => schoolLeads(host), $ = s => host.querySelector(s);
    $('#slS').onchange = e => { sf.status = e.target.value; again(); }; if ($('#slC')) $('#slC').onchange = e => { sf.counsellor = e.target.value; again(); };
    $('#slQ').onchange = e => { sf.q = e.target.value; again(); }; $('#slDue').onclick = () => { sf.due = !sf.due; again(); };
    host.querySelectorAll('.slSt').forEach(s => s.onchange = async () => { try { await O('/school-leads/' + s.dataset.id, J('PATCH', { status: s.value })); toast('Status updated'); again(); } catch (e) { alert(e.message); again(); } });
    host.querySelectorAll('.slAs').forEach(s => s.onchange = async () => { try { await O('/school-leads/' + s.dataset.id, J('PATCH', { assignedTo: s.value || null })); toast('Counsellor assigned'); } catch (e) { alert(e.message); again(); } });
    host.querySelectorAll('.slOpen').forEach(b => b.onclick = () => openLead(Number(b.closest('tr').dataset.id), again, d.statuses, staff));
    $('#slAdd').onclick = () => openLead(0, again, d.statuses, staff);
    if ($('#slImp')) $('#slImp').onclick = () => importCsv(again, staff);
  }
  const FIELDS = [['school', 'School name'], ['city', 'City'], ['state', 'State'], ['board', 'Board (CBSE, ICSE, State)'], ['contact', 'Contact person'], ['designation', 'Designation (Principal, Head, Coordinator)'], ['phone', 'Phone (10 digits)'], ['whatsapp', 'WhatsApp (10 digits)'], ['email', 'Email'], ['source', 'Source (referral, event, call)']];
  const xcRow = c => `<div class="xcRow" style="display:grid;grid-template-columns:1fr 1fr;gap:.3rem .5rem;margin-top:.5rem;padding-top:.5rem;border-top:1px dashed var(--border)"><input data-x="name" placeholder="Name" value="${esc((c && c.name) || '')}"><input data-x="designation" placeholder="Designation" value="${esc((c && c.designation) || '')}"><input data-x="phone" placeholder="Mobile (10 digits)" inputmode="numeric" maxlength="10" value="${esc((c && c.phone) || '')}"><input data-x="email" placeholder="Email" value="${esc((c && c.email) || '')}"><button class="btn secondary xcDel" type="button" style="margin:0;grid-column:1/-1;justify-self:end;padding:.2rem .6rem;font-size:.78rem">Remove</button></div>`;
  async function openLead(id, again, statuses, staff) {
    let L = { school: '', status: 'new' }, log = [], school = null;
    if (id) { try { const r = await O('/school-leads/' + id); L = r.lead; log = r.log; school = r.school; } catch (e) { return alert(e.message); } }
    const ICONS = { call: '📞', meeting: '🤝', whatsapp: '💬', email: '✉️', note: '📝', status: '🔁', created: '✨' };
    const m = modal(`<div style="display:flex;align-items:center;gap:.5rem"><h2 style="margin:0;flex:1">${id ? esc(L.school) : 'Add a school lead'}</h2><button class="btn secondary" id="ldX" style="margin:0">Close</button></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:1rem;margin-top:.5rem"><div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 .7rem">${FIELDS.map(([k, l]) => `<div style="${['school', 'designation', 'email'].includes(k) ? 'grid-column:1/-1' : ''}"><label>${l}</label><input data-f="${k}" value="${esc(L[k] || '')}"></div>`).join('')}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 .7rem"><div><label>Status</label>${stSel(L.status || 'new', 'id="ldSt"', statuses)}</div><div><label>Next follow-up</label><input type="date" data-f="nextFollowUp" value="${esc(L.nextFollowUp || '')}"></div></div>
      ${isAdm() ? `<label>Counsellor</label><select id="ldAs"><option value="">Unassigned</option>${staff.map(u => `<option value="${u.id}" ${u.id === L.assignedTo ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : ''}
      <label>Notes</label><textarea data-f="note" rows="3">${esc(L.note || '')}</textarea><div id="ldE" style="color:#b91c1c;font-size:.85rem;min-height:1.2em"></div>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap"><button class="btn" id="ldS" style="margin:0">${id ? 'Save changes' : 'Add school lead'}</button>${id && tel(L.phone) ? `<a class="btn secondary" style="margin:0;text-decoration:none" href="tel:${esc(L.phone)}">Call</a>` : ''}${id ? '<button class="btn secondary" id="ldMsg" style="margin:0">Message with template</button>' : ''}${id && isAdm() && !L.schoolId ? '<button class="btn secondary" id="ldWon" style="margin:0">Mark won and set up school</button>' : ''}${id && isAdm() ? '<button class="btn secondary danger" id="ldDel" style="margin:0">Delete</button>' : ''}</div></div>
      <div>${id ? `<div style="border:1px solid var(--border);border-radius:10px;padding:.7rem;margin-bottom:.7rem"><b>Other contacts at this school</b><div class="muted" style="font-size:.8rem">Another head, a coordinator, the accounts or admission desk: name, designation, mobile and email.</div><div id="xcWrap">${(L.contacts || []).map(xcRow).join('')}</div><div style="display:flex;gap:.5rem;margin-top:.5rem;flex-wrap:wrap"><button class="btn secondary" id="xcAdd" style="margin:0">+ Add a contact</button><button class="btn" id="xcSave" style="margin:0">Save contacts</button></div><div id="xcE" style="color:#b91c1c;font-size:.82rem;min-height:1.1em"></div></div>` : ''}${id ? `<div style="border:1px solid var(--border);border-radius:10px;padding:.7rem"><b>Log a call, meeting or message</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-top:.4rem"><select id="lgK"><option value="call">📞 Call</option><option value="meeting">🤝 Meeting</option><option value="whatsapp">💬 WhatsApp</option><option value="email">✉️ Email</option><option value="note">📝 Note</option></select><input type="date" id="lgN" title="Next follow-up"></div><textarea id="lgT" rows="2" placeholder="What happened, what was agreed" style="margin-top:.4rem"></textarea><button class="btn secondary" id="lgS" style="margin:.4rem 0 0">Save to log</button> <span class="muted" style="font-size:.78rem">The date sets the next follow-up.</span></div>
        ${school ? `<div style="border:1px solid #BBE5D3;background:#F0FBF6;border-radius:10px;padding:.7rem;margin-top:.7rem"><b>Active school</b><div class="muted" style="font-size:.82rem">Link code <b>${esc(school.code)}</b> · ${school.isOpen ? 'activity open' : 'activity not open yet'}. Set student counts, class-wise links and see live progress under Career Discovery, Schools.</div></div>` : ''}
        <div style="margin-top:.7rem">${log.map(x => `<div style="border-bottom:1px solid var(--border);padding:.45rem 0"><div>${ICONS[x.kind] || '📝'} ${esc(x.text)}</div><div class="muted" style="font-size:.74rem">${esc(x.by)} · ${new Date(x.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div>`).join('') || '<p class="muted">No activity yet.</p>'}</div>` : '<p class="muted">Add the school first. You can then log calls and meetings against it.</p>'}</div></div>`, 980);
    const $ = s => m.querySelector(s); $('#ldX').onclick = () => { m.remove(); again(); };
    const collect = () => { const b = {}; m.querySelectorAll('[data-f]').forEach(i => { b[i.dataset.f] = i.value; }); b.status = $('#ldSt').value; if ($('#ldAs')) b.assignedTo = $('#ldAs').value || null; return b; };
    $('#ldS').onclick = async () => { try { const b = collect(); if (id) await O('/school-leads/' + id, J('PATCH', b)); else await O('/school-leads', J('POST', b)); toast(id ? 'Saved' : 'School lead added'); m.remove(); again(); } catch (e) { $('#ldE').textContent = e.message; } };
    if (id) {
      const xcBind = () => m.querySelectorAll('.xcDel').forEach(b => { b.onclick = () => b.closest('.xcRow').remove(); });
      xcBind();
      $('#xcAdd').onclick = () => { $('#xcWrap').insertAdjacentHTML('beforeend', xcRow()); xcBind(); };
      $('#xcSave').onclick = async () => { try { const contacts = [...m.querySelectorAll('.xcRow')].map(r => Object.fromEntries([...r.querySelectorAll('[data-x]')].map(i => [i.dataset.x, i.value]))); await O('/school-leads/' + id + '/contacts', J('PUT', { contacts })); toast('Contacts saved'); $('#xcE').textContent = ''; } catch (e) { $('#xcE').textContent = e.message; } };
      $('#lgS').onclick = async () => { try { const b = { kind: $('#lgK').value, text: $('#lgT').value }; if ($('#lgN').value) b.nextFollowUp = $('#lgN').value; await O('/school-leads/' + id + '/log', J('POST', b)); toast('Logged'); m.remove(); openLead(id, again, statuses, staff); } catch (e) { $('#ldE').textContent = e.message; } };
      $('#ldMsg').onclick = () => { const ctx = { school: L.school, contact: L.contact, phone: L.whatsapp || L.phone, schoolId: school ? school.id : '' };
        if (school) { const lk = location.origin + '/career.html?school=' + school.code, cls = Object.keys(school.headcount || {}).filter(c => school.headcount[c] > 0); Object.assign(ctx, { link: lk, links: cls.map(c => 'Class ' + c + ': ' + lk + '&class=' + c).join('\n'), classes: cls.join(', '), total: cls.reduce((a, c) => a + school.headcount[c], 0), done: cls.reduce((a, c) => a + ((school.joined || {})[c] || 0), 0) }); }
        compose({ category: 'school', ctx, onSent: () => O('/school-leads/' + id + '/log', J('POST', { kind: 'whatsapp', text: 'WhatsApp template sent to the school.' })).catch(() => {}) }); };
      if ($('#ldWon')) $('#ldWon').onclick = async () => { if (!confirm('Mark ' + L.school + ' as won and set it up for the Career Discovery activity?')) return; try { await O('/school-leads/' + id + '/convert', J('POST', {})); toast('School set up. Add student counts under Career Discovery, Schools.'); m.remove(); again(); } catch (e) { $('#ldE').textContent = e.message; } };
      if ($('#ldDel')) $('#ldDel').onclick = async () => { try { if (await permDelete('/ops/school-leads/' + id, 'Delete the school lead "' + L.school + '" and its log?')) { toast('Deleted'); m.remove(); again(); } } catch (e) { alert(e.message); } };
    }
  }
  function csvRows(txt) { const out = []; let row = [], cur = '', q = false; for (let i = 0; i < txt.length; i++) { const c = txt[i]; if (q) { if (c === '"' && txt[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim())) out.push(row); row = []; } else cur += c; } row.push(cur); if (row.some(x => x.trim())) out.push(row); return out; }
  function importCsv(again, staff) {
    const m = modal(`<h2 style="margin-top:0">Import school leads from CSV</h2><p class="muted">In Excel or Google Sheets choose File, Save as CSV. Use these column names in the first row (any order, extra columns are ignored): <b>School, City, State, Board, Contact, Designation, Phone, WhatsApp, Email, Notes</b>. Rows that repeat a school and phone already saved are skipped.</p>
      <input type="file" id="imF" accept=".csv,text/csv"><label>Assign all to</label><select id="imA"><option value="">Unassigned for now</option>${staff.map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select><div id="imE" style="min-height:1.4em;margin:.5rem 0;font-weight:600"></div>
      <div style="display:flex;gap:.5rem"><button class="btn" id="imGo" style="margin:0">Import</button><button class="btn secondary" id="imX" style="margin:0">Cancel</button></div>`, 560);
    const $ = s => m.querySelector(s); $('#imX').onclick = () => m.remove();
    const MAP = { school: ['school', 'school name', 'name of school', 'institution'], city: ['city', 'town'], state: ['state'], board: ['board'], contact: ['contact', 'contact person', 'name', 'principal', 'head'], designation: ['designation', 'role', 'title'], phone: ['phone', 'mobile', 'contact number', 'number', 'phone number'], whatsapp: ['whatsapp', 'whatsapp number'], email: ['email', 'e-mail'], note: ['notes', 'note', 'remarks'] };
    $('#imGo').onclick = async () => { const f = $('#imF').files[0], e = $('#imE'); if (!f) { e.style.color = '#b91c1c'; e.textContent = 'Choose a CSV file first.'; return; }
      try { const rows = csvRows(await f.text()), head = rows.shift().map(h => h.trim().toLowerCase()), idx = {}; Object.keys(MAP).forEach(k => { idx[k] = head.findIndex(h => MAP[k].includes(h)); });
        if (idx.school < 0) { e.style.color = '#b91c1c'; e.textContent = 'I could not find a "School" column in the first row.'; return; }
        const data = rows.map(r => Object.fromEntries(Object.keys(MAP).map(k => [k, idx[k] >= 0 ? (r[idx[k]] || '').trim() : '']))); e.style.color = '#1E2A78'; e.textContent = 'Importing ' + data.length + ' rows…';
        const r = await O('/school-leads/import', J('POST', { rows: data, assignedTo: $('#imA').value || null })); toast(r.added + ' added, ' + r.skipped + ' skipped'); m.remove(); again(); } catch (x) { e.style.color = '#b91c1c'; e.textContent = x.message; } };
  }

  window.NSOps = { compose, loadTemplates, schoolLeads };
  // Keep the "Reports" tab count fresh so a counsellor is prompted when a student has submitted
  setInterval(() => { try { if (typeof token !== 'undefined' && token && currentAdmin && window.refreshReportBadge) window.refreshReportBadge(); } catch (e) { /* ignore */ } }, 60000);
  setTimeout(() => { try { if (typeof token !== 'undefined' && token && currentAdmin && window.refreshReportBadge) window.refreshReportBadge(); } catch (e) { /* ignore */ } }, 2500);
})();
