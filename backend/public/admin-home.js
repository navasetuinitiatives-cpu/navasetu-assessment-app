/* Admin home (counsellor blobs), master lead sheet, delete-password setting and staff photos. Loaded by admin.html after the main script.
   Uses that page's globals: api(), currentAdmin, openLeadDetail(), styleStatusSelect(), LEAD_STATUSES, permDelete(). */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isAdm = () => currentAdmin && currentAdmin.role === 'platform_admin';
  const M = (p, o) => api('/master' + p, o);
  const J = (m, b) => ({ method: m, body: JSON.stringify(b) });
  // Pastel colours that follow the lead's progress: cool (new) to warm (working on it) to green (won), red for closed
  const STAGE_COL = { identified: ['#ECE9F7', '#4B4380'], fresh_lead: ['#D9F0FB', '#0B5675'], contacted: ['#FFF3BF', '#7A5800'], outreach_sent: ['#FFE5CC', '#8A4A0A'], follow_up_pending: ['#FFDDE5', '#9B2A4A'], assessment_filled: ['#EBDDFA', '#5A2D8C'], counselling_booked: ['#DCE4FB', '#2D3F96'], proposal_sent: ['#D4F1EC', '#0E5E55'], counselled: ['#D6F2E1', '#1D6B41'], counselling_2: ['#DDF4D2', '#3B6B1E'], counselling_3: ['#E8F6C9', '#566B16'], plan_taken: ['#C4EBCB', '#14532D'], junked: ['#FFD6D9', '#9B1C2C'], free_assmt_filled: ['#EBDDFA', '#5A2D8C'], free_consult_booked: ['#E3E8FB', '#2D3F96'], free_consult_done: ['#D8F0EE', '#0E5E55'], plans_shared: ['#FFF0C2', '#7A5800'], c2_booked: ['#DCE4FB', '#2D3F96'], c3_booked: ['#DCE4FB', '#2D3F96'], interaction_sch: ['#FFE5CC', '#8A4A0A'], completed: ['#C4EBCB', '#14532D'] };
  let meta = null, staff = [];
  const stageLabel = k => ((meta && meta.stages.find(s => s.key === k)) || {}).label || k;
  const catLabel = k => ((meta && meta.categories.find(s => s.key === k)) || {}).label || k;
  const initials = n => String(n || '?').replace(/^(dr|mr|mrs|ms)\.?\s+/i, '').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const stageList = cat => { const ks = (meta.stagesFor || {})[cat]; return ks ? ks.map(k => meta.stages.find(s => s.key === k)).filter(Boolean) : meta.stages; };
  const stageSel = (cur, attrs, cat) => `<select class="statusSelect" ${attrs}>${stageList(cat).concat(stageList(cat).some(s => s.key === cur) ? [] : meta.stages.filter(s => s.key === cur)).map(s => `<option value="${s.key}" ${s.key === cur ? 'selected' : ''}>${s.label}</option>`).join('')}</select>`;
  const CAT_COL = { 'A&C - School': ['#DCE4FB', '#2D3F96'], 'A&C - UG': ['#E3DAF7', '#4B3A8C'], 'A&C - PG': ['#F3D9F0', '#7A2A74'], 'Online - UG': ['#D6F0F5', '#0E5C6B'], 'Online - PG': ['#CFEFE6', '#0E5E4A'], WX: ['#FFE8CC', '#8A4A0A'], LC: ['#FFF1B8', '#7A5800'], TW: ['#FFD9E1', '#9B2A4A'], 'Def Sch': ['#D5ECD0', '#2D6A1E'], 'Pub Sch': ['#E4EDC4', '#566B16'], 'Pvt Sch': ['#FBE0CF', '#8C3F14'], SPS: ['#D9E8FB', '#1F4E8C'] };
  const catChip = c => c ? `<span class="chip" style="background:${(CAT_COL[c] || ['#EEF1FB'])[0]};color:${(CAT_COL[c] || [, '#1E2A78'])[1]}">${esc(c)}</span>` : '<span class="muted">—</span>';
  const paint = sel => { const c = STAGE_COL[sel.value] || STAGE_COL.fresh_lead; sel.style.background = c[0]; sel.style.color = c[1]; };

  /* ---------------- Home: one blob per counsellor ---------------- */
  const css = `<style>
  .blobs{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:1rem;margin-top:1rem}
  @media(max-width:760px){.blobs{grid-template-columns:1fr 1fr;gap:.6rem}.blob{padding:.8rem}.fbar{flex-wrap:wrap}.fbar>*{flex:1 1 140px}}
  .blob{background:#fff;border:1px solid var(--border);border-radius:18px;padding:1.1rem;cursor:pointer;text-align:center;transition:box-shadow .15s,transform .15s}
  .blob:hover{box-shadow:0 6px 20px rgba(10,14,39,.12);transform:translateY(-2px);border-color:var(--gold)}
  .blob .ph{width:84px;height:84px;border-radius:50%;margin:0 auto .5rem;border:3px solid var(--gold);object-fit:cover;display:flex;align-items:center;justify-content:center;background:#EEF1FB;color:var(--primary);font-weight:700;font-size:1.6rem}
  .blob h3{margin:.1rem 0;font-size:1rem}.blob .tt{color:#6B7280;font-size:.78rem;min-height:1.1em}
  .blob .big{font-size:2rem;font-weight:700;color:var(--primary);line-height:1.1;margin:.4rem 0 0}.blob .bl{font-size:.72rem;color:#6B7280;margin-bottom:.4rem}
  .blob .chips{display:flex;flex-wrap:wrap;gap:.25rem;justify-content:center}
  .chip{border-radius:999px;padding:.12rem .55rem;font-size:.7rem;font-weight:600;white-space:nowrap}
  .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.75rem;margin-top:.75rem}
  .tile{background:#fff;border:1px solid var(--border);border-radius:12px;padding:.7rem .9rem}.tile b{display:block;font-size:1.4rem;color:var(--primary)}.tile span{font-size:.75rem;color:#6B7280}
  .fbar{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin:.75rem 0}.fbar select,.fbar input{width:auto;min-width:150px}
  .catb{border:1px solid var(--border);background:#fff;border-radius:999px;padding:.3rem .8rem;font-size:.82rem;cursor:pointer;margin:0}.catb.on{background:var(--primary);color:#fff;border-color:var(--primary)}
  .mdl{position:fixed;inset:0;background:rgba(10,14,39,.55);z-index:50;display:flex;align-items:flex-start;justify-content:center;padding:4vh 1rem;overflow:auto}.mdl>div{background:#fff;border-radius:14px;padding:1.25rem;max-width:520px;width:100%}
  </style>`;
  const chips = o => meta.stages.map(s => o.stages[s.key] ? `<span class="chip" style="background:${STAGE_COL[s.key][0]};color:${STAGE_COL[s.key][1]}">${s.label} ${o.stages[s.key]}</span>` : '').join('') || '<span class="muted">No leads yet</span>';
  const blob = c => `<div class="blob" data-id="${esc(c.id)}">${c.photo ? `<img class="ph" src="${esc(c.photo)}" alt="">` : `<div class="ph">${c.id === 'none' ? '?' : esc(initials(c.name))}</div>`}
    <h3>${esc(c.name)}</h3><div class="tt">${esc(c.title)}</div><div class="big">${c.total}</div><div class="bl">leads assigned</div><div class="chips">${chips(c)}</div></div>`;

  window.homeLoad = async function () {
    const root = document.getElementById('homeRoot'); if (!root) return;
    try {
      const d = await M('/summary'); meta = d;
      const list = d.counsellors.concat(d.unassigned ? [d.unassigned] : []);
      const T = d.totals, won = T.stages.plan_taken || 0, lost = T.stages.junked || 0, open = T.total - won - lost, pool = d.unassigned ? d.unassigned.total : 0;
      const conv = c => (c.total ? Math.round((c.stages.plan_taken || 0) * 100 / c.total) : 0);
      const dash = `<div class="tiles"><div class="tile"><b>${T.total}</b><span>Total leads</span></div><div class="tile"><b>${open}</b><span>Open</span></div><div class="tile"><b>${won}</b><span>Won (plan taken)</span></div><div class="tile"><b>${lost}</b><span>Lost (closed)</span></div></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:1rem;margin:1rem 0">
        ${isAdm() ? `<div class="card" style="margin:0"><h3 style="margin-top:0">Needs attention</h3><div style="font-size:1.8rem;font-weight:700">${pool}</div><div class="muted">lead${pool === 1 ? '' : 's'} sitting in the unassigned pool</div>${pool ? '<button class="btn secondary" id="dbPool" style="margin:.6rem 0 0">View leads →</button>' : ''}</div>` : ''}
        <div class="card" style="margin:0"><h3 style="margin-top:0">By counsellor</h3>${d.counsellors.filter(c => c.total).map(c => `<div style="display:flex;justify-content:space-between;gap:.5rem;border-top:1px solid var(--border);padding:.4rem 0"><span>${esc(c.name)}</span><span class="muted">${c.total} lead${c.total === 1 ? '' : 's'} · ${conv(c)}% conv.</span></div>`).join('') || '<p class="muted" style="margin:0">No leads assigned yet.</p>'}</div>
        <div class="card" style="margin:0"><h3 style="margin-top:0">Recently updated</h3>${(d.recent || []).map(r => `<div class="dbRec" data-k="${esc(r.key)}" style="display:flex;justify-content:space-between;gap:.5rem;align-items:center;border-top:1px solid var(--border);padding:.4rem 0;cursor:pointer"><span>${esc(r.name)} ${stageChip(r.stage)}</span><span class="muted" style="font-size:.8rem;white-space:nowrap">${fmtWhen(r.updatedAt)}</span></div>`).join('') || '<p class="muted" style="margin:0">Nothing yet.</p>'}</div></div>`;
      root.innerHTML = css + dash + `<div class="card"><h2 style="margin:0">${isAdm() ? 'Counsellors' : 'My leads'}</h2><p class="muted" style="margin:.2rem 0 0">${isAdm() ? 'Tap a counsellor to see every lead assigned to them.' : 'Tap your card to see your leads.'}</p>
      ${isAdm() ? `<div class="tiles"><div class="tile"><b>${d.totals.total}</b><span>All leads</span></div>${d.categories.map(c => `<div class="tile"><b>${d.totals.categories[c.key]}</b><span>${c.label}</span></div>`).join('')}</div>` : ''}
      <div class="blobs">${list.map(blob).join('') || '<p class="muted">No counsellors yet. Add them under Staff.</p>'}</div></div><div id="homeLeads"></div>`;
      const dp = root.querySelector('#dbPool'); if (dp && d.unassigned) dp.onclick = () => homeOpen('none', d.unassigned);
      root.querySelectorAll('.dbRec').forEach(r => r.onclick = () => openLeadPage(r.dataset.k));
      root.querySelectorAll('.blob').forEach(b => b.onclick = () => homeOpen(b.dataset.id, list.find(x => String(x.id) === b.dataset.id)));
    } catch (e) { root.innerHTML = `<div class="card muted">${esc(e.message)}</div>`; }
  };

  async function homeOpen(id, c) {
    const root = document.getElementById('homeRoot');
    const d = await M('/leads?counsellor=' + encodeURIComponent(id === 'none' ? 'none' : id));
    if (!staff.length && isAdm()) staff = (await M('/staff')).staff;
    root.innerHTML = css + `<div class="card"><button class="btn secondary" id="hmBack" style="margin:0 0 .75rem">← Back to home</button>
      <div style="display:flex;align-items:center;gap:.9rem;flex-wrap:wrap">${c.photo ? `<img class="ph" style="width:64px;height:64px;border-radius:50%;border:3px solid var(--gold);object-fit:cover" src="${esc(c.photo)}">` : ''}<div><h2 style="margin:0">${esc(c.name)}</h2><span class="muted">${esc(c.title)} · ${d.total} leads</span></div></div>
      <div class="chips" style="margin:.75rem 0;display:flex;gap:.3rem;flex-wrap:wrap">${chips(c)}</div>${leadsTable(d.leads, d.canTransfer, 'home')}</div>`;
    document.getElementById('hmBack').onclick = homeLoad;
    wireTable(root, d.leads, () => homeOpen(id, c));
  }

  /* ---------------- shared lead table ---------------- */
  const stageChip = k => { const c = STAGE_COL[k] || STAGE_COL.fresh_lead, st = (meta.stages.find(x => x.key === k) || {}).label || k; return `<span class="chip" style="background:${c[0]};color:${c[1]};white-space:nowrap">${esc(st)}</span>`; };
  const fmtWhen = v => { try { return new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
  function leadsTable(rows, canTransfer, where) {
    if (!rows.length) return '<p class="muted">No leads here.</p>';
    return `<div style="overflow:auto"><table class="lt"><thead><tr><th>Name</th><th>Category</th><th>Details</th><th>Contact</th>${canTransfer ? '<th>Counsellor</th>' : ''}<th>Stage</th><th>Last updated</th><th></th></tr></thead><tbody>
    ${rows.map(l => `<tr data-k="${esc(l.key)}"><td><b>${esc(l.name)}</b>${l.unseen ? `<div><span class="chip mnew" style="background:#DBEAFE;color:#1D4ED8;display:inline-block;white-space:normal;max-width:230px;font-size:.72rem;line-height:1.3;border-radius:8px;margin-top:2px" title="${esc(l.unseen.by ? 'By ' + l.unseen.by : '')}">● Update: ${esc(l.unseen.label)}${l.unseen.by ? ' · ' + esc(l.unseen.by) : ''}</span></div>` : ''}${l.code ? `<div class="muted" style="font-size:.75rem">${esc(l.code)}</div>` : ''}${l.review ? '<div><span class="chip" style="background:#FFE4C7;color:#9A3412">● Assessment filled, report to review</span></div>' : ''}${l.parent && l.category !== 'individual' ? `<div class="muted">${esc(l.parent)}</div>` : ''}</td><td>${isAdm() ? `<select class="mcat" style="width:8rem;max-width:8rem;margin:0;font-size:.85rem;padding:.3rem"><option value="">No category</option>${Object.keys(CAT_COL).map(c => `<option ${c === l.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : catChip(l.cat)} ${clientChip(l.client)}</td><td class="muted">${esc(l.sub)}</td><td>${esc(l.contact)}${l.email ? `<div class="muted">${esc(l.email)}</div>` : ''}</td>
    ${canTransfer ? `<td><select class="mxfer" style="width:auto"><option value="">Unassigned</option>${staff.map(s => `<option value="${s.id}" ${s.id === l.assignedTo ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>${l.selfAssigned && l.assignedTo ? '<div class="muted" style="font-size:.72rem">Self-assigned (added by them)</div>' : ''}</td>` : ''}
    <td>${stageChip(l.stage)}</td><td class="muted" style="min-width:90px">${fmtWhen(l.updatedAt)}</td>
    <td style="white-space:nowrap"><button class="btn secondary mopen" style="margin:0">Open</button>${isAdm() ? ' <button class="btn secondary danger mdel" style="margin:0">Delete</button>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function wireTable(scope, rows, reload) {
    scope.querySelectorAll('.mstage').forEach(sel => {
      paint(sel);
      sel.onchange = async () => { const k = sel.closest('tr').dataset.k; try { await M('/leads/' + k + '/status', J('PUT', { stage: sel.value })); paint(sel); } catch (e) { alert(e.message); reload(); } };
    });
    scope.querySelectorAll('.mcat').forEach(sel => sel.onchange = async () => { const k = sel.closest('tr').dataset.k; try { await M('/leads/' + k + '/category', J('PUT', { category: sel.value })); reload(); } catch (e) { alert(e.message); reload(); } });
    scope.querySelectorAll('.mxfer').forEach(sel => sel.onchange = async () => { const k = sel.closest('tr').dataset.k; try { await M('/leads/' + k + '/assign', J('PUT', { counsellorId: sel.value || null })); reload(); } catch (e) { alert(e.message); reload(); } });
    scope.querySelectorAll('tbody tr td:first-child').forEach(td => { td.style.cursor = 'pointer'; td.onclick = () => openLead(rows.find(r => r.key === td.closest('tr').dataset.k)); });
    scope.querySelectorAll('.mopen').forEach(b => b.onclick = () => openLead(rows.find(r => r.key === b.closest('tr').dataset.k)));
    scope.querySelectorAll('.mdel').forEach(b => b.onclick = async () => {
      const l = rows.find(r => r.key === b.closest('tr').dataset.k);
      try { if (await permDelete('/master/leads/' + l.key, `Permanently delete "${l.name}" (${l.cat || 'lead'}) and everything attached to it?`)) reload(); } catch (e) { alert(e.message); }
    });
  }
  function openLead(l) { if (l) openLeadPage(l.key); }

  /* ---------------- Leads tab: the master sheet ---------------- */
  const F = { category: '', counsellor: '', stage: '', client: '', q: '' };
  const clientChip = c => c === 'paid' ? '<span class="chip" style="background:#D1FAE5;color:#065F46">Paid</span>' : c === 'free' ? '<span class="chip" style="background:#FEF3C7;color:#92400E">Free</span>' : c === 'school' ? '<span class="chip" style="background:#E0E7FF;color:#3730A3">School</span>' : '';
    function showReset(name, contact, r, after) {
    const link = location.origin + '/career.html';
    const who = r.newLogin ? 'your mobile number ' + r.mobile : 'your registered email or mobile number';
    const msg = 'Hello! Here is your NavaSetu ' + (r.newLogin ? 'login set-up' : 'password reset') + ' code: ' + r.code + '. Open ' + link + ', tap "Forgot password?" and enter ' + who + ', this code and a new password' + (r.newLogin ? ' (this creates your login)' : '') + '. It works once and is valid for ' + r.validDays + ' days. NavaSetu Initiatives, 8448835109';
    const w = tel(contact) ? 'https://wa.me/91' + tel(contact) + '?text=' + encodeURIComponent(msg) : '';
    const m = modal(`<h2 style="margin-top:0">${r.newLogin ? 'Login set-up code for ' : 'Reset code for '}${esc(name)}</h2>${r.newLogin ? '<p class="muted" style="margin-top:0">This student has no login yet. When they use this code with their mobile number, a login is created and linked to their existing reports.</p>' : ''}<div style="font-size:2rem;font-weight:700;letter-spacing:.2em;text-align:center;background:#F9FAFB;border:1px dashed var(--gold);border-radius:10px;padding:.8rem;margin:.5rem 0">${esc(r.code)}</div><p class="muted">Give this to the student. It works once and is valid for ${r.validDays} days. It is shown only now; it is not saved anywhere readable.</p><textarea rows="4" readonly>${esc(msg)}</textarea><div style="display:flex;gap:.5rem;margin-top:.8rem;flex-wrap:wrap">${w ? `<a class="btn" style="margin:0;text-decoration:none" target="_blank" href="${w}">Send on WhatsApp</a>` : ''}<button class="btn secondary" id="rcCopy" style="margin:0">Copy message</button><button class="btn secondary" id="rcX" style="margin:0 0 0 auto">Close</button></div>`);
    m.querySelector('#rcX').onclick = () => { m.remove(); if (after) after(); }; m.querySelector('#rcCopy').onclick = () => { try { navigator.clipboard.writeText(msg); m.querySelector('#rcCopy').textContent = 'Copied'; } catch (e) { /* ignore */ } };
  }
  function resetCard() {
    const root = document.getElementById('masterRoot'); if (!root || document.getElementById('rstCard')) return;
    const c = document.createElement('div'); c.id = 'rstCard'; c.className = 'card'; c.style.padding = '1rem';
    c.innerHTML = `<div style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap"><b>Reset a student's password</b><input id="rsQ" placeholder="Student name, mobile or email" style="flex:1;min-width:200px;width:auto"><button class="btn secondary" id="rsGo" style="margin:0">Find student</button></div><div id="rsOut" class="muted" style="margin-top:.5rem">Find the student, then generate a one-time code to give them. They enter it under "Forgot password?" on the student login page.</div>`;
    root.parentNode.insertBefore(c, root);
    const go = async () => { const out = c.querySelector('#rsOut'), q = c.querySelector('#rsQ').value.trim(); if (q.length < 3) { out.textContent = 'Type at least 3 characters.'; return; }
      try { const r = await M('/students?q=' + encodeURIComponent(q));
        out.innerHTML = r.students.length ? r.students.map(s => `<div style="display:flex;gap:.6rem;align-items:center;border-top:1px solid var(--border);padding:.4rem 0;flex-wrap:wrap"><div style="flex:1;min-width:180px"><b>${esc(s.name)}</b> <span class="muted">${esc(s.classLabel ? 'Class ' + s.classLabel + ' · ' : '')}${esc(s.phone || s.email || '')}</span></div><button class="btn secondary rsDo" data-id="${s.id}" style="margin:0">Generate reset code</button></div>`).join('') : 'No student account found. If the student never registered, there is no password to reset.';
        out.querySelectorAll('.rsDo').forEach(b => b.onclick = async () => { const s = r.students.find(x => x.id === b.dataset.id); try { const x = await M('/students/' + s.id + '/reset-code', J('POST', {})); showReset(s.name, s.phone, x); } catch (e) { alert(e.message); } });
      } catch (e) { out.textContent = e.message; } };
    c.querySelector('#rsGo').onclick = go; c.querySelector('#rsQ').onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  window.masterLoad = async function () {
    const root = document.getElementById('masterRoot'); if (!root) return; resetCard();
    try {
      if (!meta) meta = await M('/summary');
      if (!staff.length && isAdm()) staff = (await M('/staff')).staff;
      const qs = Object.entries(F).filter(e => e[1]).map(e => e[0] + '=' + encodeURIComponent(e[1])).join('&');
      const d = await M('/leads' + (qs ? '?' + qs : ''));
      if (isAdm()) d.leads.sort((a, b) => (b.unseen ? 1 : 0) - (a.unseen ? 1 : 0));   // leads with new updates first
      root.innerHTML = css + `<div class="fbar"><button class="catb ${F.category ? '' : 'on'}" data-c="">All</button>${meta.categories.map(c => `<button class="catb ${F.category === c.key ? 'on' : ''}" data-c="${c.key}">${c.label}</button>`).join('')}</div>
        <div class="fbar">${isAdm() ? `<select id="mfC"><option value="">All counsellors</option><option value="none" ${F.counsellor === 'none' ? 'selected' : ''}>Unassigned</option>${staff.map(s => `<option value="${s.id}" ${F.counsellor === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}
        <select id="mfCl"><option value="">Free and Paid</option><option value="free" ${F.client === 'free' ? 'selected' : ''}>Free only</option><option value="paid" ${F.client === 'paid' ? 'selected' : ''}>Paid only</option><option value="school" ${F.client === 'school' ? 'selected' : ''}>School programme</option></select>
        <select id="mfS"><option value="">All stages</option>${stageList(F.category).map(s => `<option value="${s.key}" ${F.stage === s.key ? 'selected' : ''}>${s.label}</option>`).join('')}</select>
        <select id="mfSub"><option value="">All categories</option>${meta.categories.map(c => `<option ${F.category === c.key ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select><input id="mfQ" placeholder="Search name, phone, email" value="${esc(F.q)}"><span class="muted">${d.total} lead${d.total === 1 ? '' : 's'}</span><button class="btn" id="mfAdd" style="margin:0 0 0 auto">+ Add lead</button></div>${leadsTable(d.leads, d.canTransfer, 'master')}`;
      root.querySelectorAll('.catb').forEach(b => b.onclick = () => { F.category = b.dataset.c; F.stage = ''; masterLoad(); });
      const c = root.querySelector('#mfC'); if (c) c.onchange = () => { F.counsellor = c.value; masterLoad(); };
      root.querySelector('#mfCl').onchange = e => { F.client = e.target.value; masterLoad(); };
      root.querySelector('#mfS').onchange = e => { F.stage = e.target.value; masterLoad(); };
      const sb = root.querySelector('#mfSub'); if (sb) sb.onchange = () => { F.category = sb.value; F.stage = ''; masterLoad(); };
      root.querySelector('#mfAdd').onclick = () => { if (window.NSCrm) NSCrm.addLead(() => masterLoad()); };
      let tm; root.querySelector('#mfQ').oninput = e => { F.q = e.target.value; clearTimeout(tm); tm = setTimeout(() => { masterLoad().then(() => { const q = document.getElementById('mfQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }); }, 350); };
      wireTable(root, d.leads, masterLoad);
      const nu = isAdm() ? d.leads.filter(l => l.unseen).length : 0;
      if (nu) { const bar = document.createElement('div'); bar.style.cssText = 'margin:.4rem 0;padding:.5rem .8rem;border-radius:10px;background:#DBEAFE;color:#1D4ED8;display:flex;gap:.8rem;align-items:center;flex-wrap:wrap'; bar.innerHTML = `<b>● ${nu} lead${nu === 1 ? ' has' : 's have'} new updates</b><span style="font-size:.85rem">(a blue tag stays until you open the lead)</span><button class="btn secondary" style="margin:0 0 0 auto">Mark all as seen</button>`; bar.querySelector('button').onclick = async () => { try { await M('/seen-all', { method: 'POST' }); masterLoad(); } catch (e) { alert(e.message); } }; root.insertBefore(bar, root.querySelector('table') ? root.querySelector('table').parentElement : null); }
    } catch (e) { root.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  };

  /* ---------------- Settings: delete password ---------------- */
  window.delPwCardLoad = async function () {
    const card = document.getElementById('delPwCard'); if (!card || !isAdm()) return;
    let set = false; try { set = (await M('/delete-password')).set; } catch (e) { /* not an admin */ }
    card.innerHTML = `<h2>Delete password</h2><p class="muted">Every permanent delete (leads, schools, teacher names, staff, codes) asks for this password. Until you set one, deleting stays locked. Status: <b>${set ? 'set' : 'not set'}</b>.</p>
      <label>New delete password <span class="muted">(min 6 characters)</span></label><input id="dpNew" type="password" autocomplete="new-password">
      <label>Your login password <span class="muted">(to confirm it is you)</span></label><input id="dpAcc" type="password" autocomplete="current-password">
      <button class="btn" id="dpSave">${set ? 'Change delete password' : 'Set delete password'}</button><p class="muted" id="dpMsg"></p>`;
    card.querySelector('#dpSave').onclick = async () => {
      const msg = card.querySelector('#dpMsg'); msg.textContent = '';
      try { await M('/delete-password', J('PUT', { newPassword: card.querySelector('#dpNew').value, accountPassword: card.querySelector('#dpAcc').value })); delPwCardLoad(); }
      catch (e) { msg.textContent = e.message; }
    };
  };

  /* ---------------- Settings: email (Gmail) ---------------- */
  window.mailCardLoad = async function () {
    const card = document.getElementById('mailCard'); if (!card || !isAdm()) return;
    let st = { configured: false }; try { st = await M('/mail/status'); } catch (e) { /* not an admin */ }
    const via = st.route === 'gmail' ? 'Gmail' + (st.account ? ' (' + st.account + ')' : ' (navasetuinitiatives@gmail.com)') : st.route === 'resend' ? 'Resend' : '';
    card.innerHTML = `<h2>Email sending</h2><p class="muted">Everyone on the team sends email from the app (leads, school invitations, roster templates) as NavaSetu. Status: <b>${st.configured ? 'connected via ' + esc(via) : 'not connected yet'}</b>.</p>
      ${st.hasClient ? `<button class="btn" id="mcGo">${st.route === 'gmail' ? 'Reconnect Gmail' : 'Connect Gmail'}</button>${st.account && !st.fromEnv ? ' <button class="btn secondary danger" id="mcOff">Disconnect</button>' : ''}<p class="muted" style="font-size:.8rem">A Google sign-in opens. Choose navasetuinitiatives@gmail.com and allow "Send email on your behalf".</p>`
      : `<p class="muted">One-time setup: add GMAIL_OAUTH_CLIENT_ID and GMAIL_OAUTH_CLIENT_SECRET (a Google "Web application" OAuth client) in Railway, and add this redirect URI to that client in Google Cloud: <b style="word-break:break-all">${esc(st.redirectUri || '')}</b>. Then come back and click Connect Gmail.</p>`}
      ${st.configured ? `<label>Send a test email to</label><input id="mtTo" type="email" placeholder="your own email"><button class="btn" id="mtGo">Send test</button>` : ''}<p class="muted" id="mtMsg"></p>`;
    const msg = card.querySelector('#mtMsg');
    const go = card.querySelector('#mcGo'); if (go) go.onclick = async () => { try { const r = await M('/mail/google/start'); location.href = r.url; } catch (e) { msg.textContent = e.message; } };
    const off = card.querySelector('#mcOff'); if (off) off.onclick = async () => { try { await M('/mail/google', { method: 'DELETE' }); mailCardLoad(); } catch (e) { msg.textContent = e.message; } };
    const t = card.querySelector('#mtGo'); if (t) t.onclick = async () => {
      msg.textContent = 'Sending...'; t.disabled = true;
      try { await M('/mail/test', J('POST', { to: card.querySelector('#mtTo').value })); msg.textContent = 'Sent. Check that inbox (and spam).'; }
      catch (e) { msg.textContent = e.message; } t.disabled = false;
    };
  };

  /* ---------------- Staff: title + photo ---------------- */
  // Photo picker with crop: drag to position, slide to zoom, then "Use photo" (returns a 256px square JPEG, or null if cancelled)
  window.shrinkImg = file => new Promise((ok, no) => {
    const fr = new FileReader();
    fr.onerror = () => no(new Error('Could not read that file.'));
    fr.onload = () => { const img = new Image(); img.onerror = () => no(new Error('Could not read that image.')); img.onload = () => {
      const V = 300, ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,20,40,.6);z-index:10050;display:flex;align-items:center;justify-content:center;padding:12px';
      ov.innerHTML = '<div style="background:#fff;border-radius:14px;padding:18px;width:360px;max-width:100%;text-align:center;font-family:inherit"><h3 style="margin:0 0 4px">Adjust photo</h3><div style="color:#5B6577;font-size:.85rem;margin-bottom:10px">Drag the photo to position it. Use the slider to zoom. The circle is what students see.</div><div id="crW" style="position:relative;width:' + V + 'px;height:' + V + 'px;margin:0 auto;overflow:hidden;background:#222;border-radius:10px;touch-action:none;cursor:grab"><canvas id="crC" width="' + V + '" height="' + V + '" style="display:block"></canvas><div style="position:absolute;inset:0;pointer-events:none;border-radius:50%;box-shadow:0 0 0 400px rgba(255,255,255,.62);border:2px solid #C8952A"></div></div><div style="margin:12px 0 4px;display:flex;gap:8px;align-items:center;justify-content:center"><span style="font-size:.8rem">Zoom</span><input type="range" id="crZ" min="100" max="300" value="100" style="width:200px"></div><div style="display:flex;gap:8px;justify-content:center;margin-top:10px"><button type="button" id="crOk" class="btn" style="margin:0">Use photo</button><button type="button" id="crNo" class="btn secondary" style="margin:0">Cancel</button></div></div>';
      document.body.appendChild(ov);
      const cv = ov.querySelector('#crC'), cx = cv.getContext('2d'), z = ov.querySelector('#crZ'), s0 = V / Math.min(img.width, img.height);
      let sc = s0, ox = (V - img.width * sc) / 2, oy = (V - img.height * sc) / 2;
      const clamp = () => { ox = Math.min(0, Math.max(V - img.width * sc, ox)); oy = Math.min(0, Math.max(V - img.height * sc, oy)); };
      const draw = () => { clamp(); cx.fillStyle = '#222'; cx.fillRect(0, 0, V, V); cx.drawImage(img, ox, oy, img.width * sc, img.height * sc); };
      const zoomTo = (f, px, py) => { const old = sc; sc = s0 * f; ox = px - (px - ox) * sc / old; oy = py - (py - oy) * sc / old; draw(); };
      z.oninput = () => zoomTo(z.value / 100, V / 2, V / 2);
      let drag = null; const w = ov.querySelector('#crW');
      w.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, ox, oy }; w.setPointerCapture(e.pointerId); w.style.cursor = 'grabbing'; };
      w.onpointermove = e => { if (!drag) return; ox = drag.ox + e.clientX - drag.x; oy = drag.oy + e.clientY - drag.y; draw(); };
      w.onpointerup = () => { drag = null; w.style.cursor = 'grab'; };
      w.onwheel = e => { e.preventDefault(); z.value = Math.min(300, Math.max(100, Number(z.value) - Math.sign(e.deltaY) * 10)); const r = w.getBoundingClientRect(); zoomTo(z.value / 100, e.clientX - r.left, e.clientY - r.top); };
      ov.querySelector('#crNo').onclick = () => { ov.remove(); ok(null); };
      ov.querySelector('#crOk').onclick = () => { const o = document.createElement('canvas'); o.width = o.height = 256; const x = o.getContext('2d'); x.drawImage(img, ox * 256 / V, oy * 256 / V, img.width * sc * 256 / V, img.height * sc * 256 / V); ov.remove(); ok(o.toDataURL('image/jpeg', 0.85)); };
      draw();
    }; img.src = fr.result; }; fr.readAsDataURL(file);
  });
  window.loadStaffProfile = async function (id) {
    try {
      const d = await api('/career/admin/counsellor-profiles'), p = d.staff.find(s => s.id === id); if (!p) return;
      document.getElementById('adminFormTitleTxt').value = p.title || ''; { const ph = document.getElementById('adminFormPhoneTxt'); if (ph) ph.value = p.phone || ''; }
      const pv = document.getElementById('adminFormPhotoPrev'); if (p.photo) { pv.src = p.photo; pv.style.display = ''; }
    } catch (e) { /* optional */ }
  };
  window.saveStaffProfile = async function (id, email) {
    const title = document.getElementById('adminFormTitleTxt').value.trim(), phEl = document.getElementById('adminFormPhoneTxt'), phone = phEl ? phEl.value.trim() : '', f = window._staffPhotoData;
    if (!title && !f && !phone) return;
    if (!id) { const l = await api('/admin/admins'); const a = l.admins.find(x => String(x.email).toLowerCase() === String(email).toLowerCase()); id = a && a.id; }
    if (!id) return;
    const body = { title }; if (phEl) body.phone = phone; if (f) body.photo = f;
    await api('/career/admin/counsellor-profiles/' + id, J('PUT', body)); window._staffPhotoData = null; window._staffPhotoFile = null;
  };
  // The crop opens the moment a photo is chosen, so it can be positioned before saving
  async function cropStaffPhoto(file) {
    const pv = document.getElementById('adminFormPhotoPrev'), inp = document.getElementById('adminFormPhoto');
    try { const ph = await shrinkImg(file); if (!ph) { if (!window._staffPhotoData) inp.value = ''; return; } window._staffPhotoData = ph; window._staffPhotoFile = file; pv.src = ph; pv.style.display = '';
      let adj = document.getElementById('adminFormPhotoAdj'); if (!adj) { adj = document.createElement('button'); adj.type = 'button'; adj.id = 'adminFormPhotoAdj'; adj.className = 'btn secondary'; adj.style.cssText = 'margin:0;padding:.25rem .6rem'; adj.textContent = 'Adjust photo'; adj.onclick = () => window._staffPhotoFile && cropStaffPhoto(window._staffPhotoFile); inp.parentNode.appendChild(adj); } adj.style.display = ''; }
    catch (e) { alert(e.message); }
  }
  document.addEventListener('change', e => { if (e.target && e.target.id === 'adminFormPhoto' && e.target.files[0]) cropStaffPhoto(e.target.files[0]); });

  /* ---------------- The lead page (all four categories) ---------------- */
  const ICON = { call: '📞', whatsapp: '💬', email: '✉️', sms: '📱', meeting: '🤝', note: '📝' };
  const SLOTS = ['9:00 am - 10:00 am', '10:00 am - 11:00 am', '11:00 am - 12:00 noon', '12:00 noon - 1:00 pm', '2:00 pm - 3:00 pm', '3:00 pm - 4:00 pm', '4:00 pm - 5:00 pm', '5:00 pm - 6:00 pm', '6:00 pm - 7:00 pm', '7:00 pm - 8:00 pm'];
  let plansCache = null;
  const when = s => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  const day = s => { const d = new Date(String(s).length === 10 ? s + 'T00:00:00' : s); return isNaN(d) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const tel = v => String(v || '').replace(/\D/g, '').slice(-10);
  const modal = html => { const m = document.createElement('div'); m.className = 'mdl'; m.innerHTML = '<div>' + html + '</div>'; document.body.appendChild(m); m.onclick = e => { if (e.target === m) m.remove(); }; return m; };

  window.openLeadPage = async function (key) {
    if (isAdm()) M('/leads/' + key + '/seen', { method: 'POST' }).catch(() => {});
    const nav = document.getElementById('navLeads'); if (nav) { document.querySelectorAll('nav button').forEach(b => b.classList.remove('active')); nav.classList.add('active'); }
    document.querySelectorAll('main section').forEach(s => s.classList.remove('active')); document.getElementById('tab-leads').classList.add('active');
    const tab = document.getElementById('tab-leads'); let host = document.getElementById('leadPage');
    if (!host) { host = document.createElement('div'); host.id = 'leadPage'; tab.prepend(host); }
    [...tab.children].forEach(c => { if (c !== host) c.style.display = 'none'; });
    host.style.display = ''; host.innerHTML = css + '<div class="card muted">Loading…</div>';
    try {
      if (!meta) meta = await M('/summary');
      if (!plansCache) plansCache = await M('/plans');
      if (!staff.length && isAdm()) staff = (await M('/staff')).staff;
      const d = await M('/leads/' + key + '/detail'); renderLeadPage(host, d);
    } catch (e) { host.innerHTML = `<div class="card"><button class="btn secondary" id="lpBack">← Back</button><p class="muted">${esc(e.message)}</p></div>`; host.querySelector('#lpBack').onclick = closeLeadPage; }
  };
  function closeLeadPage() {
    const tab = document.getElementById('tab-leads'), host = document.getElementById('leadPage'); if (host) host.style.display = 'none';
    [...tab.children].forEach(c => { if (c !== host && c.id !== 'leadDetailCard') c.style.display = ''; });
    masterLoad(); if (document.getElementById('tab-home').classList.contains('active')) homeLoad();
  }
  window.closeLeadPage = closeLeadPage;

  function renderLeadPage(host, d) {
    const reload = () => openLeadPage(d.key), c = d.comms || [];
    const stSel = stageSel(d.stage, 'id="lpStage" class="statusSelect"', d.cat);
    const coSel = d.canTransfer ? `<select id="lpCo" style="width:auto"><option value="">Unassigned</option>${staff.map(s => `<option value="${s.id}" ${s.id === d.assignedTo ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : `<span class="muted">${esc(d.assignedName || 'You')}</span>`;
    const wa = tel(d.contact) ? `https://wa.me/91${tel(d.contact)}` : '';
    const planLocked = d.plan && !d.plan.manual;
    const rep = d.reports || {};
    host.innerHTML = css + `<div class="card"><button class="btn secondary" id="lpBack" style="margin:0 0 .75rem">← Back to leads</button>
      <div style="display:flex;gap:.75rem;align-items:center;flex-wrap:wrap"><h2 style="margin:0">${esc(d.name)}</h2>${clientChip(d.client)}${stSel}<span class="muted">Counsellor:</span> ${coSel}
      <span style="margin-left:auto;display:flex;gap:.4rem;flex-wrap:wrap">${d.contact ? `<button class="btn secondary" id="lpCall" style="margin:0">Call</button>` : ''}${wa ? `<button class="btn secondary" id="lpWaChat" style="margin:0">WhatsApp</button>` : ''}<button class="btn secondary" id="lpWa" style="margin:0">WhatsApp template</button><button class="btn" id="lpMail" style="margin:0">Email from NavaSetu</button>${isAdm() ? '<button class="btn secondary danger" id="lpDel" style="margin:0">Delete</button>' : ''}</span></div></div>
    ${(rep.detailed && rep.detailed.status === 'submitted') ? `<div class="card" style="border-left:4px solid #D9822B;background:#FFF7ED"><b>Assessment filled.</b> ${esc(d.name)} has submitted the detailed assessment. The report stays locked for the student until you review and approve it.
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem"><a class="btn secondary" style="margin:0;text-decoration:none" href="${esc(rep.detailed.preview)}" target="_blank">1. Review the report</a><button class="btn" id="lpAppr" style="margin:0">2. Approve and release</button><button class="btn secondary danger" id="lpRet" style="margin:0">Return to student</button></div><div class="muted" id="lpRM" style="margin-top:.4rem"></div></div>` : ''}
    ${studentCard(d)}
    ${codesCard(d)}
    ${planCard(d)}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:1rem;align-items:start"><div>
      <div class="card"><h3 style="margin-top:0">Contact and details</h3><table style="margin:0"><tr><td class="muted" style="width:34%">Mobile</td><td>${esc(d.contact || '—')}</td></tr><tr><td class="muted">Email</td><td>${esc(d.email || '—')}</td></tr>${d.fields.map(f => `<tr><td class="muted">${esc(f[0])}</td><td>${esc(f[1])}</td></tr>`).join('')}<tr><td class="muted">Added</td><td>${d.createdAt ? day(d.createdAt) : '—'}</td></tr></table>
        ${d.classicUserId ? `<button class="btn secondary" id="lpClassic" style="margin-top:.75rem">Open full client record (reports, appointments)</button>` : ''}${d.schoolId ? `<button class="btn secondary" id="lpSchool" style="margin-top:.75rem">Open school roster and reports</button>` : ''}${(d.loginUserId || d.leadId || d.classicUserId) ? `<button class="btn secondary" id="lpReset" style="margin-top:.75rem">Reset student password</button>` : ''}</div>
      <div class="card"><h3 style="margin-top:0">Plan and notes</h3>
        <label>Plan taken</label><select id="lpPlan" ${planLocked ? 'disabled' : ''}><option value="">No plan noted</option>${plansCache.plans.map(p => `<option value="${p.key}" ${d.plan && d.plan.key === p.key ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
        ${planLocked ? '<div class="muted">Set from the access code this client used.</div>' : '<button class="btn secondary" id="lpPlanSave" style="margin-top:.5rem">Save plan</button>'}
        <label>Internal note <span class="muted">(only staff see this)</span></label><textarea id="lpNote" rows="3">${esc(d.note)}</textarea><button class="btn secondary" id="lpNoteSave" style="margin-top:.5rem">Save note</button> <span class="muted" id="lpMsg"></span></div>
      <div class="card"><h3 style="margin-top:0">Reports</h3>${rep.free || rep.detailed ? `<div style="display:flex;gap:.6rem;flex-wrap:wrap;align-items:center">${rep.free ? `<a style="display:inline-block;margin:0;text-decoration:none;padding:.55rem 1rem;border-radius:10px;background:#EEF0FF;border:1px solid #D9DDF5;color:#1E2A78;font-weight:600" target="_blank" href="${rep.free}">Free career report</a>` : ''}${rep.detailed && rep.detailed.preview ? `<a style="display:inline-block;margin:0;text-decoration:none;padding:.55rem 1rem;border-radius:10px;background:#EEF0FF;border:1px solid #D9DDF5;color:#1E2A78;font-weight:600" target="_blank" href="${rep.detailed.preview}">Detailed report and dashboard (as the student sees it)</a>` : ''}</div>${rep.detailed ? `<p class="muted" style="margin:.5rem 0 0">Detailed report status: <b>${esc(rep.detailed.status)}</b>${rep.detailed.status === 'submitted' ? '. Review it under Learning Curve > Reports to review.' : ''}</p>` : ''}` : '<p class="muted" style="margin:0">No career reports for this lead yet.</p>'}</div>
</div><div>
      <div class="card"><h3 style="margin-top:0">Log a communication</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem"><select id="cmT">${Object.keys(ICON).map(k => `<option value="${k}">${ICON[k]} ${k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select><select id="cmD"><option value="out">We contacted them</option><option value="in">They contacted us</option></select></div>
        <label>What was it about? <span class="muted">(short)</span></label><input id="cmS" maxlength="200"><label>Details</label><textarea id="cmB" rows="3" placeholder="What was said, what was agreed, next step…"></textarea><button class="btn" id="cmGo" style="margin-top:.5rem">Save to log</button> <span class="muted" id="cmMsg"></span></div>
      <div class="card"><h3 style="margin-top:0">Communication history <span class="muted" style="font-weight:400">(${c.length})</span></h3>${c.length ? c.map(x => `<div class="cmi" data-id="${x.id}" style="border-bottom:1px solid var(--border);padding:.55rem 0;cursor:pointer"><div style="display:flex;gap:.5rem;align-items:center"><span>${ICON[x.type] || '📝'}</span><b style="flex:1">${esc(x.summary)}</b><span class="muted" style="font-size:.75rem">${when(x.created_at)}</span></div><div class="muted" style="font-size:.78rem">${x.direction === 'in' ? 'They contacted us' : 'We contacted them'} · ${esc(x.created_by_name || '')} · tap for details</div></div>`).join('') : '<p class="muted" style="margin:0">Nothing logged yet.</p>'}</div>
      <div class="card"><h3 style="margin-top:0">Calendar events</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem"><input id="evT" placeholder="e.g. Counselling call" maxlength="160"><input id="evW" type="datetime-local"></div><input id="evN" placeholder="Notes (optional)" style="margin-top:.5rem"><div style="display:flex;gap:.5rem;margin-top:.5rem;flex-wrap:wrap"><input id="evM" placeholder="Google Meet link (optional)" style="flex:1;min-width:200px"><a class="btn secondary" href="https://meet.new" target="_blank" rel="noopener" style="margin:0;text-decoration:none">Create Meet link</a></div><div class="muted" style="font-size:.76rem;margin-top:.25rem">Tap Create Meet link, copy the link Google shows, and paste it here.</div><button class="btn secondary" id="evGo" style="margin-top:.5rem">Add to calendar</button> <span class="muted" id="evMsg"></span>
        ${(d.events || []).map(e => `<div style="border-top:1px solid var(--border);margin-top:.6rem;padding-top:.5rem;display:flex;gap:.5rem;align-items:center"><div style="flex:1"><b>${esc(e.title)}</b><div class="muted" style="font-size:.78rem">${when(e.starts_at)}${e.notes ? ' · ' + esc(e.notes) : ''}</div>${e.meet_link ? `<div style="font-size:.8rem;margin-top:.15rem"><a href="${esc(e.meet_link)}" target="_blank" rel="noopener">${esc(e.meet_link.replace('https://', ''))}</a></div>` : ''}</div>${e.meet_link ? `<button class="btn secondary evcp" data-id="${e.id}" style="margin:0;padding:.2rem .5rem">Copy link</button><button class="btn secondary evwa" data-id="${e.id}" style="margin:0;padding:.2rem .5rem">WhatsApp</button>` : `<button class="btn secondary evadd" data-id="${e.id}" style="margin:0;padding:.2rem .5rem">Add Meet link</button>`}<button class="btn secondary evdel" data-id="${e.id}" style="margin:0;padding:.2rem .5rem">Remove</button></div>`).join('')}</div></div></div>`;
    const $ = s => host.querySelector(s), msg = (id, t, ok) => { const e = $(id); e.style.color = ok ? '#1f7a55' : '#b91c1c'; e.textContent = t; };
    $('#lpBack').onclick = closeLeadPage;
    const st = $('#lpStage'); paint(st); st.onchange = async () => { try { await M('/leads/' + d.key + '/status', J('PUT', { stage: st.value })); paint(st); } catch (e) { alert(e.message); reload(); } };
    const co = $('#lpCo'); if (co) co.onchange = async () => { try { await M('/leads/' + d.key + '/assign', J('PUT', { counsellorId: co.value || null })); reload(); } catch (e) { alert(e.message); reload(); } };
    if ($('#lpReset')) $('#lpReset').onclick = async () => {
      if (!confirm('Generate a one-time reset code for ' + d.name + '? Any earlier unused code stops working.')) return;
      try { const r = await M('/leads/' + d.key + '/reset-code', J('POST', {})); showReset(d.name, d.contact, r, reload); } catch (e) { alert(e.message); } };
    if ($('#lpClassic')) $('#lpClassic').onclick = () => { closeLeadPage(); openLeadDetail(d.classicUserId); };
    if ($('#lpSchool')) $('#lpSchool').onclick = () => { showTab('schools'); document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.id === 'navSchools')); openSchool(d.schoolId); };
    if ($('#lpDel')) $('#lpDel').onclick = async () => { try { if (await permDelete('/master/leads/' + d.key, `Permanently delete "${d.name}" and everything attached to it?`)) closeLeadPage(); } catch (e) { alert(e.message); } };
    if ($('#lpPlanSave')) $('#lpPlanSave').onclick = async () => { try { await M('/leads/' + d.key + '/plan', J('PUT', { planKey: $('#lpPlan').value || null })); msg('#lpMsg', 'Plan saved.', 1); } catch (e) { msg('#lpMsg', e.message); } };
    $('#lpNoteSave').onclick = async () => { try { await M('/leads/' + d.key + '/note', J('PUT', { note: $('#lpNote').value })); msg('#lpMsg', 'Note saved.', 1); } catch (e) { msg('#lpMsg', e.message); } };
    $('#cmGo').onclick = async () => { try { await M('/leads/' + d.key + '/comms', J('POST', { type: $('#cmT').value, direction: $('#cmD').value, summary: $('#cmS').value, body: $('#cmB').value })); reload(); } catch (e) { msg('#cmMsg', e.message); } };
    host.querySelectorAll('.cmi').forEach(r => r.onclick = () => { const x = c.find(y => String(y.id) === r.dataset.id); const m = modal(`<h2 style="margin-top:0">${ICON[x.type] || ''} ${esc(x.summary)}</h2><div class="muted" style="margin-bottom:.6rem">${esc(x.type)} · ${x.direction === 'in' ? 'they contacted us' : 'we contacted them'} · ${esc(x.created_by_name || '')} · ${when(x.created_at)}</div><div style="white-space:pre-wrap;background:#F9FAFB;border:1px solid var(--border);border-radius:8px;padding:.7rem;min-height:3rem">${esc(x.body || 'No details were written.')}</div><div style="display:flex;gap:.5rem;margin-top:1rem">${isAdm() ? '<button class="btn secondary danger" id="mdD" style="margin:0">Delete entry</button>' : ''}<button class="btn secondary" id="mdX" style="margin:0 0 0 auto">Close</button></div>`);
      m.querySelector('#mdX').onclick = () => m.remove(); const dd = m.querySelector('#mdD'); if (dd) dd.onclick = async () => { try { if (await permDelete(`/master/leads/${d.key}/comms/${x.id}`, 'Delete this log entry?')) { m.remove(); reload(); } } catch (e) { alert(e.message); } }; });
    const evOf = id => (d.events || []).find(x => String(x.id) === String(id));
    const copyTxt = t => { try { navigator.clipboard.writeText(t); return true; } catch (e) { return false; } };
    host.querySelectorAll('.evcp').forEach(b => b.onclick = () => { const e = evOf(b.dataset.id); b.textContent = copyTxt(e.meet_link) ? 'Copied' : 'Copy failed'; });
    host.querySelectorAll('.evadd').forEach(b => b.onclick = async () => { const v = prompt('Paste the Google Meet link (open meet.new to create one):'); if (!v) return; try { await M('/leads/' + d.key + '/events/' + b.dataset.id + '/meet', J('PUT', { meetLink: v })); reload(); } catch (e) { alert(e.message); } });
    host.querySelectorAll('.evwa').forEach(b => b.onclick = () => {
      const e = evOf(b.dataset.id), at = new Date(e.starts_at), day = isNaN(at) ? '' : at.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }), tm = isNaN(at) ? '' : at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
      const msg = `Hello! This is ${d.assignedName || 'your counsellor'} from NavaSetu Initiatives. Your ${e.title} for ${d.name} is scheduled on ${day} at ${tm}.\n\nJoin on Google Meet: ${e.meet_link}\n\nPlease join 2 minutes early from a quiet place with a good internet connection, and keep any questions ready. If you need to reschedule, just reply here or WhatsApp 8448835109.\n\nNavaSetu Initiatives`;
      const w = tel(d.contact), m = modal(`<h2 style="margin-top:0">Send the Meet link to ${esc(d.name)}</h2><p class="muted" style="margin-top:0">Edit the message if you like, then send.</p><textarea id="wmT" rows="9">${esc(msg)}</textarea><div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem">${w ? '<button class="btn" id="wmGo" style="margin:0">Open WhatsApp</button>' : '<span class="muted">No phone number on this lead.</span>'}<button class="btn secondary" id="wmCp" style="margin:0">Copy message</button><button class="btn secondary" id="wmX" style="margin:0">Close</button></div>`);
      m.querySelector('#wmX').onclick = () => m.remove(); m.querySelector('#wmCp').onclick = ev => { ev.target.textContent = copyTxt(m.querySelector('#wmT').value) ? 'Copied' : 'Copy failed'; };
      if (w) m.querySelector('#wmGo').onclick = () => window.open('https://wa.me/91' + w + '?text=' + encodeURIComponent(m.querySelector('#wmT').value), '_blank');
    });
    $('#evGo').onclick = async () => { try { await M('/leads/' + d.key + '/events', J('POST', { title: $('#evT').value, startsAt: $('#evW').value, notes: $('#evN').value, meetLink: $('#evM').value })); reload(); } catch (e) { msg('#evMsg', e.message); } };
    host.querySelectorAll('.evdel').forEach(b => b.onclick = async () => { try { await M(`/leads/${d.key}/events/${b.dataset.id}`, { method: 'DELETE' }); reload(); } catch (e) { alert(e.message); } });
    $('#lpMail').onclick = () => mailModal(d, reload);
    const fld = n => ((d.fields || []).find(f => f[0] === n) || [0, ''])[1];
    const waCtx = extra => ({ student_id: d.studentCode || '', parent: fld('Parent / contact'), child: d.name, class: d.classBase || '', mobile: d.contact, leadKey: d.key, ...(extra || {}) });
    if ($('#lpCall')) $('#lpCall').onclick = () => { location.href = 'tel:' + d.contact; };
    if ($('#lpWaChat')) $('#lpWaChat').onclick = () => { window.open(wa, '_blank', 'noopener'); };
    $('#lpWa').onclick = () => window.NSOps.compose({ category: 'parent', ctx: waCtx() });
    wireStudent(d, host, reload);
    host.querySelectorAll('.cdCopy').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.c); b.textContent = 'Copied'; } catch (e) { alert(b.dataset.c); } });
    host.querySelectorAll('.cdSend').forEach(b => b.onclick = () => window.NSOps.compose({ category: 'parent', pick: 'Send access code', ctx: waCtx({ code: b.dataset.c }) }));
    if ($('#lpGen')) $('#lpGen').onclick = async () => { const pk = $('#lpGenPlan').value; if (!pk) { msg('#lpGenM', 'Choose the plan first.'); return; }
      try { const r = await api('/career/admin/detailed/codes', J('POST', { mode: 'unique', count: 1, classLabel: d.classBase || '', planKey: pk, note: 'For ' + d.name + (d.contact ? ' · ' + d.contact : '') + ' [L' + d.leadId + ']' })); await reload(); window.NSOps.compose({ category: 'parent', pick: 'Send access code', ctx: waCtx({ code: r.codes[0] }) }); } catch (e) { msg('#lpGenM', e.message); } };
    if ($('#lpAppr')) { const did = rep.detailed.id;
      $('#lpAppr').onclick = async () => { if (!confirm('Approve and release ' + d.name + "'s report? The student's dashboard opens straight away.")) return; try { await api('/career/admin/detailed/' + did + '/review', J('POST', { action: 'approve' })); if (window.refreshReportBadge) window.refreshReportBadge(); await reload(); if (confirm('Approved. Send the "Report ready" message on WhatsApp now?')) window.NSOps.compose({ category: 'parent', pick: 'Report ready', ctx: waCtx() }); } catch (e) { msg('#lpRM', e.message); } };
      $('#lpRet').onclick = async () => { const n = prompt('What should the student redo or check? This note is shown to the student.'); if (!n || !n.trim()) return; try { await api('/career/admin/detailed/' + did + '/review', J('POST', { action: 'return', note: n })); if (window.refreshReportBadge) window.refreshReportBadge(); reload(); } catch (e) { msg('#lpRM', e.message); } }; }
    if ($('#dlGo')) { $('#dlGo').onclick = async () => { const e = host.querySelector('#dlE'); e.textContent = '';
      try { await api('/career/admin/detailed/' + d.sessions.detailedId + '/deliverable', J('POST', { i: Number($('#dlPick').value), status: $('#dlSt').value, at: $('#dlDt').value })); reload(); } catch (x) { e.textContent = x.message; } };
      host.querySelectorAll('.dlEdit').forEach(a => a.onclick = ev => { ev.preventDefault(); $('#dlPick').value = a.dataset.i; $('#dlPick').scrollIntoView({ block: 'center' }); }); }
    host.querySelectorAll('.sesR').forEach(c => c.onchange = () => { const r = c.closest('.sesRow'); r.querySelector('.sesD').disabled = r.querySelector('.sesT').disabled = !c.checked; });
    host.querySelectorAll('.sesRow').forEach(row => {
      const b = row.querySelector('.sesSave'); b.onclick = async () => { const e = host.querySelector('#sesE'); e.textContent = '';
        try { await api('/career/admin/detailed/' + d.sessions.detailedId + '/stage', J('POST', { key: row.dataset.k, status: row.querySelector('.sesS').value, at: row.querySelector('.sesD').value, slot: row.querySelector('.sesT').value, reschedule: !!(row.querySelector('.sesR') && row.querySelector('.sesR').checked) })); reload(); }
        catch (x) { e.textContent = x.message; } }; });
    if (window.NSCrm) NSCrm.leadExtras(host, d, reload);
  }

  /* ---------- Student ID, access, payments and upgrade (lead page) ---------- */
  const fmtR = n => Number(n || 0).toLocaleString('en-IN');
  const dDay = x => (x ? new Date(String(x).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const MODES = ['UPI', 'Bank transfer', 'Cash', 'Cheque', 'Card', 'Other'];
  const payForm = (p, amount) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.4rem .6rem">
    <div><label>Amount received (Rs)</label><input id="${p}Amt" type="number" min="0" value="${amount == null ? '' : amount}"></div>
    <div><label>Date received</label><input id="${p}Dt" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
    <div><label>Mode</label><select id="${p}Mode">${MODES.map(m => `<option>${m}</option>`).join('')}</select></div>
    <div><label>Reference / UTR</label><input id="${p}Ref" maxlength="80"></div>
    <div><label>JV number</label><input id="${p}Jv" maxlength="40" placeholder="from NS-ERP"></div>
    <div><label>Invoice number</label><input id="${p}Inv" maxlength="40" placeholder="from NS-ERP"></div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:.4rem .6rem"><div><label>Attach invoice <span class="muted">(PDF, PNG or JPG, up to 2 MB)</span></label><input id="${p}File" type="file" accept="application/pdf,image/png,image/jpeg"></div><div><label>Note</label><input id="${p}Note" maxlength="300"></div></div>`;
  async function readPay(host, p) {
    const g = id => host.querySelector('#' + p + id), f = g('File').files[0];
    let file = null;
    if (f) { if (f.size > 2e6) throw new Error('That file is over 2 MB.'); file = { name: f.name, data: await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Could not read the file.')); r.readAsDataURL(f); }) }; }
    return { amount: g('Amt').value, date: g('Dt').value, mode: g('Mode').value, reference: g('Ref').value, jvNo: g('Jv').value, invoiceNo: g('Inv').value, note: g('Note').value, file };
  }
  async function openTxnFile(id) {
    const w = window.open('', '_blank');
    try { const r = await fetch('/api/career/admin/transactions/' + id + '/file', { headers: { Authorization: 'Bearer ' + token } }); if (!r.ok) throw new Error(((await r.json().catch(() => ({}))).error) || 'Could not open the file.'); w.location = URL.createObjectURL(await r.blob()); }
    catch (e) { w.close(); alert(e.message); }
  }
  window.openTxnFile = openTxnFile;
  window.NSPay = { payForm, readPay, openTxnFile, fmtR, dDay };
  function studentCard(d) {
    if (!d.studentCode) return '';
    const A = d.access, fl = d.accessFlags || {}, tx = d.txns || [], q = d.quote, adm = !!d.canTransfer, showPay = d.txns !== undefined;
    const stTxt = !A ? 'No plan yet' : A.state === 'open' ? 'Open' + (A.unlimited ? ', no end date' : A.lastOpen ? ' until ' + dDay(A.lastOpen) + (A.daysLeft != null && A.daysLeft <= 30 ? ' (' + A.daysLeft + ' days left)' : '') : '') : A.state === 'locked' ? 'On hold since ' + dDay(A.lockedFrom) + '. Login ends and answers are deleted on ' + dDay(A.revokeOn) : 'Past the hold period: due for clean-up';
    const col = !A || A.state === 'open' ? ['#E3F4EA', '#1E7A4A'] : ['#FEF3C7', '#92400E'];
    const chips = `${d.schoolOrigin ? `<span class="chip" style="background:#EEF1FB;color:#1E2A78">School: ${esc(d.schoolCode || '')}${d.fields && (d.fields.find(f => f[0] === 'School') || [0, ''])[1] ? ' · ' + esc((d.fields.find(f => f[0] === 'School') || [0, ''])[1]) : ''}</span>` : '<span class="chip" style="background:#F3EEF9;color:#5A3E8A">Individual client</span>'}${d.plan ? `<span class="chip" style="background:#FBF3E0;color:#8A5F0E">Plan: ${esc(d.plan.name)}</span>` : ''}`;
    const txRows = tx.map(t => `<tr><td>${esc(t.date)}</td><td>Rs ${fmtR(t.amount)}</td><td>${esc(t.kind === 'upgrade' ? 'Upgrade' : t.kind === 'other' ? 'Other' : 'Plan')}${t.plan ? '<div class="muted" style="font-size:.75rem">' + esc(t.plan) + '</div>' : ''}</td><td>${esc(t.mode)}${t.reference ? '<div class="muted" style="font-size:.75rem">' + esc(t.reference) + '</div>' : ''}</td><td>${esc(t.jvNo) || '<span class="muted">-</span>'}</td><td>${esc(t.invoiceNo) || '<span class="muted">-</span>'}</td><td>${t.hasFile ? `<a href="#" class="txF" data-id="${t.id}">Open</a>` : ''}</td></tr>`).join('');
    const upBox = q && q.options && q.options.length ? `<div style="border:1px solid #EAD9A8;background:#FBF7EA;border-radius:10px;padding:.7rem;margin-top:.9rem"><b>Upgrade the plan</b> <span class="muted">(only upwards; the student's timeline and dashboard change straight away)</span>
      <div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin:.5rem 0"><select id="upTo" style="width:auto;min-width:220px">${q.options.map(o => `<option value="${o.key}" data-a="${o.amount}">${esc(o.name)}</option>`).join('')}</select><span id="upCalc" class="muted"></span></div>
      ${payForm('up', q.options[0].amount)}<div style="display:flex;gap:.5rem;align-items:center;margin-top:.5rem;flex-wrap:wrap"><button class="btn" id="upGo" style="margin:0">Record payment and upgrade</button><button class="btn secondary" id="upWa" style="margin:0">WhatsApp the price</button><span id="upMsg" style="font-size:.85rem"></span></div></div>` : '';
    return `<div class="card"><h3 style="margin-top:0">Student ID, access and payments</h3>
      <div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap"><code style="font-size:1.05rem;background:#EEF1FB;padding:.25rem .6rem;border-radius:6px;font-weight:700" id="sidCode">${esc(d.studentCode)}</code><button class="btn secondary" id="sidCopy" style="margin:0;padding:.2rem .6rem">Copy</button>${chips}</div>
      <div class="muted" style="margin-top:.35rem">Registered on ${esc(dDay(d.registeredAt))}${d.regClass ? ' in Class ' + esc(d.regClass) : ''}.</div>
      <div style="margin-top:.7rem;display:flex;gap:.5rem;align-items:center;flex-wrap:wrap"><span class="chip" style="background:${col[0]};color:${col[1]}">Dashboard: ${esc(stTxt)}</span>${fl.closed ? '<span class="chip" style="background:#FEE2E2;color:#991B1B">Closed by staff</span>' : ''}${fl.until ? `<span class="chip" style="background:#E0F2FE;color:#075985">Extended to ${esc(dDay(fl.until))}</span>` : ''}${fl.hold ? '<span class="chip" style="background:#E9D5FF;color:#6B21A8">Protected from deletion</span>' : ''}${fl.dormant ? '<span class="chip" style="background:#E5E7EB;color:#374151">Dormant</span>' : ''}</div>
      <div style="display:flex;gap:.4rem;flex-wrap:wrap;margin-top:.5rem"><button class="btn secondary acAct" data-a="${fl.closed || (A && A.state !== 'open') ? 'reopen' : 'close'}" style="margin:0">${fl.closed || (A && A.state !== 'open') ? 'Reopen the dashboard' : 'Close the dashboard'}</button><input type="date" id="acUntil" style="width:auto"><button class="btn secondary acAct" data-a="extend" style="margin:0">Keep open until this date</button>${adm ? `<button class="btn secondary acAct" data-a="${fl.hold ? 'unhold' : 'hold'}" style="margin:0">${fl.hold ? 'Remove deletion protection' : 'Protect from deletion'}</button>` : ''}${fl.dormant ? '<button class="btn secondary acAct" data-a="wake" style="margin:0">Wake this account</button>' : ''}</div><div id="acMsg" style="font-size:.85rem;min-height:1.1em"></div>
      ${!showPay ? '' : `<h4 style="margin:1rem 0 .3rem">Payments</h4>${tx.length ? `<div style="overflow:auto"><table style="margin:0"><thead><tr><th>Date</th><th>Amount</th><th>For</th><th>Mode</th><th>JV no.</th><th>Invoice no.</th><th>File</th></tr></thead><tbody>${txRows}</tbody></table></div>` : '<p class="muted" style="margin:0">No payment recorded yet.</p>'}
      <details style="margin-top:.6rem"><summary style="cursor:pointer;font-weight:600">Record a payment</summary><div style="margin-top:.5rem">${payForm('pm', '')}<div style="display:flex;gap:.5rem;align-items:center;margin-top:.5rem"><button class="btn" id="pmGo" style="margin:0">Save payment</button><span id="pmMsg" style="font-size:.85rem"></span></div></div></details>`}
      ${showPay ? upBox : ''}</div>`;
  }
  function wireStudent(d, host, reload) {
    if (!d.studentCode) return;
    const $ = s => host.querySelector(s), say = (id, t, ok) => { const e = $(id); if (e) { e.style.color = ok ? '#1f7a55' : '#b91c1c'; e.textContent = t; } };
    $('#sidCopy').onclick = async () => { try { await navigator.clipboard.writeText(d.studentCode); $('#sidCopy').textContent = 'Copied'; } catch (e) { alert(d.studentCode); } };
    host.querySelectorAll('.txF').forEach(a => a.onclick = e => { e.preventDefault(); openTxnFile(a.dataset.id); });
    host.querySelectorAll('.acAct').forEach(b => b.onclick = async () => {
      const a = b.dataset.a; if (a === 'close' && !confirm('Close the dashboard for ' + d.name + '? Their report, career analysis, EduWatch, resources and booking will be locked.')) return;
      try { await api('/career/admin/leads/' + d.leadId + '/access', J('POST', { action: a, until: $('#acUntil').value })); reload(); } catch (e) { say('#acMsg', e.message); } });
    if ($('#pmGo')) $('#pmGo').onclick = async () => { try { const p = await readPay(host, 'pm'); await api('/career/admin/transactions', J('POST', { leadId: d.leadId, ...p })); reload(); } catch (e) { say('#pmMsg', e.message); } };
    const q = d.quote;
    if ($('#upTo') && q) {
      const calc = () => { const o = q.options.find(x => x.key === $('#upTo').value); $('#upCalc').textContent = 'Plan price Rs ' + fmtR(o.price) + (o.credit ? ', less Rs ' + fmtR(o.credit) + ' ' + q.creditLabel : '') + ' = Rs ' + fmtR(o.amount) + ' to collect'; $('#upAmt').value = o.amount; };
      $('#upTo').onchange = calc; calc();
      $('#upGo').onclick = async () => { const o = q.options.find(x => x.key === $('#upTo').value);
        if (!confirm('Upgrade ' + d.name + ' to ' + o.name + '? This cannot be undone. The payment details you entered are saved with it.')) return;
        try { const p = await readPay(host, 'up'); await api('/career/admin/leads/' + d.leadId + '/upgrade', J('POST', { toPlan: o.key, ...p })); reload(); } catch (e) { say('#upMsg', e.message); } };
      $('#upWa').onclick = () => { const o = q.options.find(x => x.key === $('#upTo').value); window.NSOps.compose({ category: 'parent', ctx: { parent: ((d.fields || []).find(f => f[0] === 'Parent / contact') || [0, ''])[1], child: d.name, class: d.classBase || '', mobile: d.contact, leadKey: d.key, student_id: d.studentCode, plan: o.name, amount: 'Rs ' + fmtR(o.amount) } }); };
    }
  }
  function codesCard(d) {
    if (!d.leadId || d.category === 'school_programme') return '';
    const cs = d.codes || [], plans = ((plansCache && plansCache.plans) || []).filter(p => !d.classBase || p.classes.includes(d.classBase));
    return `<div class="card"><h3 style="margin-top:0">Access code</h3>${cs.length ? cs.map(x => `<div style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;border-bottom:1px solid var(--border);padding:.4rem 0"><code style="font-size:.95rem;background:#F1F3FB;padding:3px 8px;border-radius:6px">${esc(x.code)}</code><span class="muted">${esc(x.plan)}</span><span class="chip" style="background:${x.status === 'revoked' ? '#FCE7E9' : x.used ? '#D1FAE5' : '#FEF3C7'};color:${x.status === 'revoked' ? '#9F1239' : x.used ? '#065F46' : '#92400E'}">${x.status === 'revoked' ? 'revoked' : x.used ? 'used' : 'not used yet'}</span><span style="margin-left:auto;display:flex;gap:.4rem"><button class="btn secondary cdCopy" data-c="${esc(x.code)}" style="margin:0;padding:.2rem .6rem">Copy</button>${!x.used && x.status !== 'revoked' ? `<button class="btn secondary cdSend" data-c="${esc(x.code)}" style="margin:0;padding:.2rem .6rem">Send on WhatsApp</button>` : ''}</span></div>`).join('') : '<p class="muted" style="margin:0 0 .5rem">No access code issued for this student yet.</p>'}
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-top:.6rem"><select id="lpGenPlan" style="width:auto;min-width:230px"><option value="">Choose the plan taken</option>${plans.map(p => `<option value="${p.key}">${esc(p.name)}</option>`).join('')}</select><button class="btn" id="lpGen" style="margin:0">Generate code</button><span class="muted" id="lpGenM"></span></div></div>`;
  }
  function planCard(d) {
    if (d.sessions) return sessionsCard(d.sessions, d.plan);
    return `<div class="card"><h3 style="margin-top:0">Plan progress and stages</h3><p class="muted" style="margin:0">${d.plan ? esc(d.plan.name) + ' is noted for this lead.' : 'No plan yet.'} The stages (assessment, report, counselling sessions, hand-holding) and the plan deliverables appear here once the student activates a plan with an access code. Everything you mark here shows on the student's dashboard.</p></div>`;
  }
  function sessionsCard(s, plan) {
    const stLbl = x => x === 'done' ? 'Done' : x === 'scheduled' ? 'Scheduled' : 'Not yet';
    const MANUAL = /session|follow-up|handholding|roadmap|shortlist|decision support|profile-building|execution plan/i, dl = s.deliverables || [], man = dl.filter(x => MANUAL.test(x.text)), delivered = dl.filter(x => x.status !== 'pending' && (MANUAL.test(x.text) || x.own)), dn = dl.filter(x => x.status === 'done').length;
    return `<div class="card"><h3 style="margin-top:0">Plan progress and stages${plan ? ' · ' + esc(plan.name) : ''}</h3><p class="muted" style="margin-top:0">Mark sessions and deliverables here. The student sees them on their dashboard straight away. A confirmed session is locked; tick "Student asked to reschedule" to change it (two reschedules allowed).</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:1.25rem;align-items:start"><div><b>Stages and sessions</b>${s.journey.map(j => j.manual ? `<div class="sesRow" data-k="${j.key}" style="border-top:1px solid var(--border);padding:.6rem ${j.status === 'done' ? '.6rem;background:#F0F1F4;border-radius:10px;color:#6B7280' : '0'};margin-top:.4rem"><b>${esc(j.label)}</b><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:.4rem;margin-top:.35rem"><select class="sesS"><option value="pending" ${j.status === 'pending' ? 'selected' : ''}>Not yet</option><option value="scheduled" ${j.status === 'scheduled' ? 'selected' : ''}>Confirmed</option><option value="done" ${j.status === 'done' ? 'selected' : ''}>Done</option></select><input type="date" class="sesD" value="${esc(j.at || '')}"${j.status === 'scheduled' ? ' disabled' : ''}><select class="sesT"${j.status === 'scheduled' ? ' disabled' : ''}><option value="">Time slot</option>${SLOTS.map(x => `<option ${x === j.slot ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div style="display:flex;gap:.6rem;align-items:center;margin-top:.4rem;flex-wrap:wrap">${j.status === 'scheduled' ? `<label style="margin:0;font-weight:400"><input type="checkbox" class="sesR" style="width:auto"> Student asked to reschedule</label><span class="muted">${j.resched || 0} of 2 used. Locked until ticked.</span>` : ''}<button class="btn secondary sesSave" style="margin:0 0 0 auto">Save</button></div></div>` : `<div style="border-top:1px solid var(--border);padding:.45rem ${j.status === 'done' ? '.6rem;background:#F0F1F4;border-radius:10px;color:#6B7280' : '0'};margin-top:.4rem;display:flex"><span style="flex:1">${esc(j.label)}</span><span class="muted">${j.status === 'done' ? 'done (automatic)' : 'waiting (automatic)'}</span></div>`).join('')}<div class="muted" id="sesE" style="color:#b91c1c"></div></div>
    <div><b>Plan deliverables</b> <span class="muted">${dn} of ${dl.length} done</span>
      ${man.length ? `<div style="border:1px solid var(--border);border-radius:10px;padding:.6rem;margin-top:.5rem;background:#FBFCFF"><div class="muted" style="margin-bottom:.3rem">Update a deliverable</div><select id="dlPick" style="width:100%">${man.map(x => `<option value="${x.i}">${esc(x.text)}${x.status !== 'pending' ? ' (' + (x.status === 'done' ? 'done' : 'scheduled') + ')' : ''}</option>`).join('')}</select>
        <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:.4rem;margin-top:.4rem"><select id="dlSt"><option value="scheduled">Scheduled</option><option value="done">Done</option><option value="pending">Not yet</option></select><input type="date" id="dlDt"><button class="btn secondary" id="dlGo" style="margin:0">Save</button></div></div>` : '<p class="muted">Nothing to update by hand for this plan. Assessment and report update by themselves.</p>'}
      ${delivered.length ? `<div style="margin-top:.6rem"><div class="muted">Delivered or scheduled</div>${delivered.map(x => `<div style="display:flex;gap:.4rem;align-items:baseline;border-top:1px solid var(--border);padding:.3rem ${x.status === 'done' ? '.5rem;background:#F0F1F4;border-radius:8px;color:#6B7280' : '0'}"><span>${x.status === 'done' ? '✅' : '🗓️'}</span><span style="flex:1">${esc(x.text)}${x.at ? ` <span class="muted">${esc(x.at)}</span>` : ''}</span>${MANUAL.test(x.text) ? `<a href="#" class="dlEdit" data-i="${x.i}" style="font-size:.78rem">Edit</a>` : ''}</div>`).join('')}</div>` : ''}
      <details style="margin-top:.6rem"><summary class="muted" style="cursor:pointer">View the full plan checklist</summary>${dl.map(x => `<div style="padding:.2rem 0;font-size:.85rem">${x.status === 'done' ? '✅' : x.status === 'scheduled' ? '🗓️' : '⬜'} ${esc(x.text)}</div>`).join('')}</details>
      <div class="muted" id="dlE" style="color:#b91c1c"></div></div></div></div>`;
  }
  function mailModal(d, reload) {
    const first = String(d.name || '').split(/\s+/)[0], me = (currentAdmin && (currentAdmin.fullName || currentAdmin.full_name)) || 'NavaSetu team';
    const m = modal(`<h2 style="margin-top:0">Email ${esc(d.name)}</h2>${d.mail ? '' : '<div style="background:#FEF3C7;border:1px solid #FDE68A;border-radius:8px;padding:.6rem;font-size:.85rem;margin-bottom:.5rem">Email sending is not set up yet. Ask your admin to add the Gmail connection (or <b>RESEND_API_KEY</b> and <b>MAIL_FROM</b>) to this app in Railway. You can still log the email below.</div>'}
      <label>To</label><input id="emTo" value="${esc(d.email)}"><label>Subject</label><input id="emS" maxlength="200"><label>Message</label><textarea id="emB" rows="9">Dear ${esc(first)},\n\n\n\nWarm regards,\n${esc(me)}\nNavaSetu Initiatives</textarea>
      <label>Attach from the resource library <span class="muted">(optional)</span></label><div id="emAt" class="muted">Loading…</div><div class="muted" id="emE" style="color:#b91c1c;margin-top:.4rem"></div><div style="display:flex;gap:.5rem;margin-top:.8rem;flex-wrap:wrap"><button class="btn" id="emGo" style="margin:0">Send from NavaSetu</button><button class="btn secondary" id="emLog" style="margin:0">Only log it</button><button class="btn secondary" id="emX" style="margin:0 0 0 auto">Cancel</button></div>`);
    const $ = s => m.querySelector(s); $('#emX').onclick = () => m.remove();
    M('/mail/attachments').then(r => { const f = r.files || []; $('#emAt').innerHTML = f.length ? f.map(x => `<label style="display:flex;gap:.5rem;align-items:center;font-weight:400;margin:.15rem 0"><input type="checkbox" class="emA" value="${x.id}" style="width:auto;margin:0"> ${esc(x.title || x.name)} <span class="muted">(${x.size ? Math.max(1, Math.round(x.size / 1024)) + ' KB' : ''})</span></label>`).join('') : 'No files yet. Add them under EduWatch &amp; Resources, team resources.'; }).catch(() => { $('#emAt').textContent = ''; });
    $('#emGo').onclick = async () => { $('#emE').textContent = ''; $('#emGo').disabled = true; try { await M('/leads/' + d.key + '/email', J('POST', { to: $('#emTo').value, subject: $('#emS').value, body: $('#emB').value, attachmentIds: [...m.querySelectorAll('.emA:checked')].map(x => Number(x.value)) })); m.remove(); reload(); } catch (e) { $('#emE').textContent = e.message; $('#emGo').disabled = false; } };
    $('#emLog').onclick = async () => { try { await M('/leads/' + d.key + '/comms', J('POST', { type: 'email', direction: 'out', summary: 'Email: ' + ($('#emS').value || '(no subject)'), body: 'To: ' + $('#emTo').value + '\n\n' + $('#emB').value })); m.remove(); reload(); } catch (e) { $('#emE').textContent = e.message; } };
  }
  window.NSHome = { esc, modal, css, M, J, isAdm, staff: () => staff, meta: () => meta, stageSel, paint, STAGE_COL };
})();

/* Acknowledgement toast: every save, upload, post or delete in the admin panel confirms (or reports the error) at the bottom of the screen. */
(function () {
  const install = () => {
  if (typeof window.api !== 'function' || window.__ackOn) return false; window.__ackOn = true;
  const raw = window.api;
  let box, timer;
  const toast = (msg, kind, ms) => {
    if (!box) { box = document.createElement('div'); box.setAttribute('role', 'status'); box.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:10000;max-width:92vw;padding:11px 18px;border-radius:12px;font:600 .92rem Inter,system-ui,sans-serif;color:#fff;box-shadow:0 8px 26px rgba(20,30,70,.28);transition:opacity .2s;pointer-events:none'; document.body.appendChild(box); }
    clearTimeout(timer); box.style.background = kind === 'err' ? '#B3261E' : kind === 'wait' ? '#1F2F5C' : '#1E7A4A'; box.textContent = (kind === 'ok' ? '✓ ' : '') + msg; box.style.opacity = '1';
    if (ms) timer = setTimeout(() => { box.style.opacity = '0'; }, ms);
  };
  const label = (path, method, body) => {
    const p = String(path);
    if (/eduwatch\/upload/.test(p)) return ['Uploading the EduWatch PDF...', 'EduWatch PDF uploaded'];
    if (/eduwatch\/edition/.test(p)) return ['Saving...', 'EduWatch edition saved'];
    if (/\/resources$/.test(p) && method === 'POST') return ['Uploading the resource...', 'Resource uploaded. Students can see it now'];
    if (/\/updates$/.test(p) && method === 'POST') return ['Posting...', 'Update posted'];
    if (/counsellor-profiles/.test(p)) return ['Saving...', 'Counsellor photo and title saved'];
    if (method === 'DELETE') return ['Deleting...', 'Deleted'];
    if (method === 'POST') return ['Working...', 'Done'];
    return ['Saving...', 'Saved'];
  };
  window.api = async function (path, options) {
    const o = options || {}, method = String(o.method || 'GET').toUpperCase(), p = String(path);
    if (method === 'GET' || /login|logout|refresh|search|preview|forgot|reset/i.test(p)) return raw.apply(this, arguments);
    const [busy, done] = label(p, method), big = o.body && String(o.body).length > 150000;
    if (big) toast(busy, 'wait');
    try { const r = await raw.apply(this, arguments); toast(done, 'ok', 3200); return r; }
    catch (e) { toast(e && e.message ? e.message : 'That did not work. Please try again.', 'err', 5000); throw e; }
  };
  return true; };
  if (!install()) { window.addEventListener('load', install); setTimeout(install, 500); }
})();
