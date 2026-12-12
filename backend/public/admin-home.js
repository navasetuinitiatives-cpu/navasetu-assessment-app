/* Admin home (counsellor blobs), master lead sheet, delete-password setting and staff photos. Loaded by admin.html after the main script.
   Uses that page's globals: api(), currentAdmin, openLeadDetail(), styleStatusSelect(), LEAD_STATUSES, permDelete(). */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isAdm = () => currentAdmin && currentAdmin.role === 'platform_admin';
  const M = (p, o) => api('/master' + p, o);
  const J = (m, b) => ({ method: m, body: JSON.stringify(b) });
  const STAGE_COL = { fresh_lead: ['#DBEAFE', '#1E3A8A'], contacted: ['#FEF3C7', '#92400E'], counselling_booked: ['#E9D5FF', '#6B21A8'], counselled: ['#CFFAFE', '#155E75'], plan_taken: ['#D1FAE5', '#065F46'], junked: ['#FCE7E9', '#9F1239'] };
  let meta = null, staff = [];
  const stageLabel = k => ((meta && meta.stages.find(s => s.key === k)) || {}).label || k;
  const catLabel = k => ((meta && meta.categories.find(s => s.key === k)) || {}).label || k;
  const initials = n => String(n || '?').replace(/^(dr|mr|mrs|ms)\.?\s+/i, '').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const stageSel = (cur, attrs) => `<select class="statusSelect" ${attrs}>${(meta.stages).map(s => `<option value="${s.key}" ${s.key === cur ? 'selected' : ''}>${s.label}</option>`).join('')}</select>`;
  const paint = sel => { const c = STAGE_COL[sel.value] || STAGE_COL.fresh_lead; sel.style.background = c[0]; sel.style.color = c[1]; };

  /* ---------------- Home: one blob per counsellor ---------------- */
  const css = `<style>
  .blobs{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:1rem;margin-top:1rem}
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
      root.innerHTML = css + `<div class="card"><h2 style="margin:0">${isAdm() ? 'Counsellors' : 'My leads'}</h2><p class="muted" style="margin:.2rem 0 0">${isAdm() ? 'Tap a counsellor to see every lead assigned to them.' : 'Tap your card to see your leads.'}</p>
      ${isAdm() ? `<div class="tiles"><div class="tile"><b>${d.totals.total}</b><span>All leads</span></div>${d.categories.map(c => `<div class="tile"><b>${d.totals.categories[c.key]}</b><span>${c.label}</span></div>`).join('')}</div>` : ''}
      <div class="blobs">${list.map(blob).join('') || '<p class="muted">No counsellors yet. Add them under Staff.</p>'}</div></div><div id="homeLeads"></div>`;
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
  function leadsTable(rows, canTransfer, where) {
    if (!rows.length) return '<p class="muted">No leads here.</p>';
    return `<div style="overflow:auto"><table><thead><tr><th>Name</th><th>Category</th><th>Details</th><th>Contact</th>${canTransfer ? '<th>Counsellor</th>' : ''}<th>Stage</th><th></th></tr></thead><tbody>
    ${rows.map(l => `<tr data-k="${esc(l.key)}"><td><b>${esc(l.name)}</b>${l.parent && l.category !== 'individual' ? `<div class="muted">${esc(l.parent)}</div>` : ''}</td><td><span class="chip" style="background:#EEF1FB;color:#1E2A78">${esc(catLabel(l.category))}</span></td><td class="muted">${esc(l.sub)}</td><td>${esc(l.contact)}${l.email ? `<div class="muted">${esc(l.email)}</div>` : ''}</td>
    ${canTransfer ? `<td><select class="mxfer" style="width:auto"><option value="">Unassigned</option>${staff.map(s => `<option value="${s.id}" ${s.id === l.assignedTo ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></td>` : ''}
    <td>${stageSel(l.stage, 'class="mstage statusSelect"')}</td>
    <td style="white-space:nowrap"><button class="btn secondary mopen" style="margin:0">Open</button>${isAdm() ? ' <button class="btn secondary danger mdel" style="margin:0">Delete</button>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function wireTable(scope, rows, reload) {
    scope.querySelectorAll('.mstage').forEach(sel => {
      paint(sel);
      sel.onchange = async () => { const k = sel.closest('tr').dataset.k; try { await M('/leads/' + k + '/status', J('PUT', { stage: sel.value })); paint(sel); } catch (e) { alert(e.message); reload(); } };
    });
    scope.querySelectorAll('.mxfer').forEach(sel => sel.onchange = async () => { const k = sel.closest('tr').dataset.k; try { await M('/leads/' + k + '/assign', J('PUT', { counsellorId: sel.value || null })); reload(); } catch (e) { alert(e.message); reload(); } });
    scope.querySelectorAll('.mopen').forEach(b => b.onclick = () => openLead(rows.find(r => r.key === b.closest('tr').dataset.k)));
    scope.querySelectorAll('.mdel').forEach(b => b.onclick = async () => {
      const l = rows.find(r => r.key === b.closest('tr').dataset.k);
      try { if (await permDelete('/master/leads/' + l.key, `Permanently delete "${l.name}" (${catLabel(l.category)}) and everything attached to it?`)) reload(); } catch (e) { alert(e.message); }
    });
  }
  function openLead(l) {
    if (!l) return;
    if (l.key[0] === 'u') { showTab('leads'); document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.id === 'navLeads')); return openLeadDetail(l.key.slice(2)); }
    if (l.key[0] === 's') { showTab('schools'); document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.id === 'navSchools')); return openSchool(l.key.slice(2)); }
    const m = document.createElement('div'); m.className = 'mdl';
    const row = (a, b) => b ? `<tr><td class="muted" style="width:38%">${a}</td><td>${esc(b)}</td></tr>` : '';
    m.innerHTML = `<div><h2 style="margin-top:0">${esc(l.name)}</h2><table style="margin:0">${row('Category', catLabel(l.category))}${row('Class', l.classLabel)}${row('School', l.school)}${row('Parent / contact', l.parent)}${row('Mobile', l.contact)}${row('Email', l.email)}${row('Counsellor', l.assignedName || 'Unassigned')}${row('Stage', stageLabel(l.stage))}${row('Added', l.createdAt ? new Date(l.createdAt).toLocaleDateString('en-IN') : '')}</table>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:1rem"><button class="btn" id="mdlRes" style="margin:0">View career result</button>${l.contact ? `<a class="btn secondary" style="text-decoration:none;margin:0" href="https://wa.me/91${String(l.contact).replace(/\D/g, '').slice(-10)}" target="_blank">WhatsApp</a>` : ''}<button class="btn secondary" id="mdlX" style="margin:0 0 0 auto">Close</button></div></div>`;
    document.body.appendChild(m); m.onclick = e => { if (e.target === m) m.remove(); };
    m.querySelector('#mdlX').onclick = () => m.remove();
    m.querySelector('#mdlRes').onclick = () => window.open('/career.html?review=lead:' + l.key.slice(2), '_blank');
  }

  /* ---------------- Leads tab: the master sheet ---------------- */
  const F = { category: '', counsellor: '', stage: '', q: '' };
  window.masterLoad = async function () {
    const root = document.getElementById('masterRoot'); if (!root) return;
    try {
      if (!meta) meta = await M('/summary');
      if (!staff.length && isAdm()) staff = (await M('/staff')).staff;
      const qs = Object.entries(F).filter(e => e[1]).map(e => e[0] + '=' + encodeURIComponent(e[1])).join('&');
      const d = await M('/leads' + (qs ? '?' + qs : ''));
      root.innerHTML = css + `<div class="fbar"><button class="catb ${F.category ? '' : 'on'}" data-c="">All</button>${meta.categories.map(c => `<button class="catb ${F.category === c.key ? 'on' : ''}" data-c="${c.key}">${c.label}</button>`).join('')}</div>
        <div class="fbar">${isAdm() ? `<select id="mfC"><option value="">All counsellors</option><option value="none" ${F.counsellor === 'none' ? 'selected' : ''}>Unassigned</option>${staff.map(s => `<option value="${s.id}" ${F.counsellor === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}
        <select id="mfS"><option value="">All stages</option>${meta.stages.map(s => `<option value="${s.key}" ${F.stage === s.key ? 'selected' : ''}>${s.label}</option>`).join('')}</select>
        <input id="mfQ" placeholder="Search name, phone, email" value="${esc(F.q)}"><span class="muted">${d.total} lead${d.total === 1 ? '' : 's'}</span></div>${leadsTable(d.leads, d.canTransfer, 'master')}`;
      root.querySelectorAll('.catb').forEach(b => b.onclick = () => { F.category = b.dataset.c; masterLoad(); });
      const c = root.querySelector('#mfC'); if (c) c.onchange = () => { F.counsellor = c.value; masterLoad(); };
      root.querySelector('#mfS').onchange = e => { F.stage = e.target.value; masterLoad(); };
      let tm; root.querySelector('#mfQ').oninput = e => { F.q = e.target.value; clearTimeout(tm); tm = setTimeout(() => { masterLoad().then(() => { const q = document.getElementById('mfQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }); }, 350); };
      wireTable(root, d.leads, masterLoad);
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

  /* ---------------- Staff: title + photo ---------------- */
  window.shrinkImg = file => new Promise((ok, no) => {
    const img = new Image(), fr = new FileReader();
    fr.onload = () => { img.onload = () => { const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), m = Math.min(img.width, img.height); x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S); ok(c.toDataURL('image/jpeg', 0.82)); }; img.onerror = () => no(new Error('That file is not a picture.')); img.src = fr.result; };
    fr.onerror = () => no(new Error('Could not read that file.')); fr.readAsDataURL(file);
  });
  window.loadStaffProfile = async function (id) {
    try {
      const d = await api('/career/admin/counsellor-profiles'), p = d.staff.find(s => s.id === id); if (!p) return;
      document.getElementById('adminFormTitleTxt').value = p.title || '';
      const pv = document.getElementById('adminFormPhotoPrev'); if (p.photo) { pv.src = p.photo; pv.style.display = ''; }
    } catch (e) { /* optional */ }
  };
  window.saveStaffProfile = async function (id, email) {
    const title = document.getElementById('adminFormTitleTxt').value.trim(), f = document.getElementById('adminFormPhoto').files[0];
    if (!title && !f) return;
    if (!id) { const l = await api('/admin/admins'); const a = l.admins.find(x => String(x.email).toLowerCase() === String(email).toLowerCase()); id = a && a.id; }
    if (!id) return;
    const body = { title }; if (f) body.photo = await shrinkImg(f);
    await api('/career/admin/counsellor-profiles/' + id, J('PUT', body));
  };
  document.addEventListener('change', e => { if (e.target && e.target.id === 'adminFormPhoto' && e.target.files[0]) { const pv = document.getElementById('adminFormPhotoPrev'); pv.src = URL.createObjectURL(e.target.files[0]); pv.style.display = ''; } });
})();
