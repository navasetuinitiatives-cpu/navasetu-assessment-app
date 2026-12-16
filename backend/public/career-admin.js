/* Learning Curve back-office, loaded by admin.html. Uses that page's globals: api(), token, currentAdmin, loadCounsellors().
   Admins: everything. Counsellors: review/approve, reports, and only the leads assigned to them. */
(function () {
  const E = window.Engine;
  let rid = 'cdRoot';
  const root = () => document.getElementById(rid);
  const $ = s => root().querySelector(s), $$ = s => root().querySelectorAll(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isAdmin = () => currentAdmin && currentAdmin.role === 'platform_admin';
  const A = (p, o) => api('/career/admin' + p, o);
  const J = b => ({ method: 'POST', body: JSON.stringify(b) });
  const st = { tab: (typeof currentAdmin !== 'undefined' && currentAdmin && currentAdmin.role === 'counsellor') ? 'sleads' : 'schools', schools: [], schoolId: '', sel: new Set(), page: 0, f: { cls: '', status: '', flagged: '' }, lf: { source: '', status: '', q: '', schoolId: '' } };
  const SLOTS = ['9:00 am - 10:00 am', '10:00 am - 11:00 am', '11:00 am - 12:00 noon', '12:00 noon - 1:00 pm', '2:00 pm - 3:00 pm', '3:00 pm - 4:00 pm', '4:00 pm - 5:00 pm', '5:00 pm - 6:00 pm', '6:00 pm - 7:00 pm', '7:00 pm - 8:00 pm'];
  const bar = (v, g) => `<div class="cdbar ${g ? 'g' : ''}"><i style="width:${v || 0}%"></i></div>`;
  const fmtD = d => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  async function dl(path, name) {
    const r = await fetch('/api/career/admin' + path, { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) return alert('Download failed'); const b = await r.blob(), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const picker = () => `<label>School</label><select id="cdsp" class="cdw">${st.schools.map(s => `<option value="${s.id}"${String(s.id) === st.schoolId ? ' selected' : ''}>${esc(s.name)} (${esc(s.code)})</option>`).join('')}</select>`;
  const needSchool = () => { root().querySelector('#cdBody').innerHTML = '<div class="card"><p class="muted">Add a school first (an admin can do this on the Schools tab).</p></div>'; };

  const CSS = `<style>
      .cd input,.cd select{width:auto}.cd .cdw{min-width:200px}.cd .row{display:flex;gap:.75rem;flex-wrap:wrap;align-items:flex-end}.cd .row label{margin-top:0}
      .cd .tabs{display:flex;gap:.4rem;margin-bottom:1rem;flex-wrap:wrap}.cd .tabs button{border:1px solid var(--border);background:#fff;border-radius:99px;padding:.35rem .9rem;cursor:pointer;font-size:.85rem;margin:0}.cd .tabs button.on{background:var(--primary);color:#fff}
      .cd .cdbar{height:9px;background:#ece7d3;border-radius:9px;overflow:hidden;min-width:80px}.cd .cdbar i{display:block;height:100%;background:var(--primary)}.cd .cdbar.g i{background:var(--gold)}
      .cd .scroll{max-height:520px;overflow:auto;border:1px solid var(--border);border-radius:6px}.cd .scroll th{position:sticky;top:0;background:#f9fafb}
      .cd .meter{display:grid;grid-template-columns:200px 1fr 44px;gap:8px;align-items:center;margin:4px 0;font-size:.85rem}.cd .tag{display:inline-block;border-radius:99px;padding:1px 9px;font-size:.72rem;font-weight:600;background:#EDE9FE;color:#5B21B6}
      .cd .tag.approved,.cd .tag.open,.cd .tag.converted{background:#D1FAE5;color:#065F46}.cd .tag.pending,.cd .tag.contacted{background:#FEF3C7;color:#92400E}.cd .tag.held,.cd .tag.closed{background:#FCE7E9;color:#9F1239}
      .cd .link{font-family:ui-monospace,monospace;font-size:.8rem;background:#f1f3fb;padding:4px 8px;border-radius:6px;word-break:break-all}.cd .err{color:var(--danger);min-height:1.2em;font-size:.85rem}
      .cd .rep h3{margin:16px 0 6px;font-size:1rem}.cd .note{background:#f1f3fb;border:1px solid #dde1f3;border-radius:8px;padding:8px 10px;font-size:.82rem}
    </style>`;
  const pills = (tabs, cur, key) => `<div class="tabs">${tabs.map(([k, l, n]) => `<button data-cdt="${k}" class="${cur === k ? 'on' : ''}">${l}${n ? ` <span style="background:#D9822B;color:#fff;border-radius:99px;padding:0 7px;font-size:.72rem">${n}</span>` : ''}</button>`).join('')}</div>`;
  async function frame(id, tabs, cur, key, views) {
    rid = id; if (tabs.length && !tabs.some(x => x[0] === st[key])) st[key] = tabs[0][0];
    root().innerHTML = CSS + `<div class="cd">${tabs.length > 1 ? pills(tabs, st[key]) : ''}<div id="cdBody"></div></div>`;
    $$('[data-cdt]').forEach(b => b.onclick = () => { st[key] = b.dataset.cdt; views.reload(); });
    try { st.schools = (await A('/schools')).schools; if (!st.schoolId && st.schools[0]) st.schoolId = String(st.schools[0].id); await views[st[key] || 'main'](); }
    catch (e) { $('#cdBody').innerHTML = `<div class="card err">${esc(e.message)}</div>`; }
  }
  // Learning Curve: schools and the school-leads CRM
  window.loadCareer = function () {
    const tabs = isAdmin() ? [['schools', 'Schools'], ['dash', 'School dashboard']] : [['schools', 'Schools']];
    return frame('cdRoot', tabs, st.tab, 'tab', { reload: window.loadCareer, schools: vSchools, dash: vDash, sleads: () => window.NSOps.schoolLeads($('#cdBody')) });
  };
  // Main panel: access codes, reports to review, EduWatch and resources
  window.loadCodes = () => frame('codesRoot', [], '', 'codesTab', { reload: window.loadCodes, main: () => vDetailed('codes') });
  window.loadReports = () => frame('reportsRoot', [], '', 'repTab', { reload: window.loadReports, main: () => vDetailed('review') });
  window.loadLibrary = function () {
    const tabs = isAdmin() ? [['ew', 'EduWatch'], ['res', 'Student resources'], ['team', 'Team resources (counsellors only)']] : [['team', 'Team resources (counsellors only)']];
    return frame('libraryRoot', tabs, st.libTab, 'libTab', { reload: window.loadLibrary, ew: vUpdates, res: () => vResources('all'), team: () => vResources('team') });
  };
  window.refreshReportBadge = async function () {
    try { const n = (await A('/detailed?status=submitted')).items.length, b = document.getElementById('navReports'); if (b) b.innerHTML = 'Reports' + (n ? ` <span style="background:#D9822B;color:#fff;border-radius:99px;padding:0 7px;font-size:.72rem">${n}</span>` : ''); } catch (e) { /* not signed in yet */ }
  };

  /* ---------- counsellor photo + title shown on each student's dashboard ---------- */
  const shrinkOld = file => new Promise((ok, no) => {
    const img = new Image(), fr = new FileReader();
    fr.onload = () => { img.onload = () => { const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), m = Math.min(img.width, img.height); x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S); ok(c.toDataURL('image/jpeg', 0.82)); }; img.onerror = () => no(new Error('Could not read that image.')); img.src = fr.result; };
    fr.onerror = () => no(new Error('Could not read that file.')); fr.readAsDataURL(file);
  });
  
  const shrink = file => window.shrinkImg(file);

  /* ---------- Detailed (paid) reports: access codes + approval ---------- */
  async function showDetailed(id) {
    let d; try { d = await A('/detailed/' + id); } catch (e) { return alert(e.message); }
    let ri = {}; if (d.result) { try { ri = await A('/detailed/' + id + '/replace-info'); } catch (e) { ri = {}; } }
    const old = document.getElementById('cdDM'); if (old) old.remove();
    const m = document.createElement('div'); m.id = 'cdDM';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;overflow:auto;padding:20px';
    const R = d.result, favOpts = R ? R.paths.filter(p => p.scenario !== 'Not open').map(p => `<option value="${p.id}"${p.id === (d.favourite || R.favourite) ? ' selected' : ''}>${esc(p.name)} (${esc(p.scenario)})</option>`).join('') : '';
    m.innerHTML = `<div style="background:#fff;max-width:980px;margin:0 auto;border-radius:12px;padding:16px">
      <div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(d.student.name)} · Class ${esc(d.student.classLabel)} <span class="tag">${esc(d.status)}</span></h2><div><a class="btn secondary" style="text-decoration:none" target="_blank" href="/premium.html?preview=${id}">Open student's dashboard</a> ${R ? '<button class="btn" id="cdDP" style="margin:0 4px">Download / print report (PDF)</button> ' : ''}<button class="btn secondary" id="cdDX">Close</button></div></div>
      ${d.plan ? `<div class="card"><h3 style="margin:0 0 6px">Counselling progress · ${esc(d.plan.name)}${d.plan.validUntil ? ' · dashboard valid till ' + esc(d.plan.validUntil) : ''}</h3><p class="muted" style="margin:0 0 8px">The student sees these stages on their dashboard. Assessment and report update by themselves; mark each session below.</p>
        ${d.plan.journey.map(j => j.manual ? `<div class="row" data-k="${j.key}" style="align-items:flex-end"><div style="min-width:280px"><b>${esc(j.label)}</b></div><div><label>Status</label><select class="cdsS"><option value="pending"${j.status === 'pending' ? ' selected' : ''}>Not yet</option><option value="scheduled"${j.status === 'scheduled' ? ' selected' : ''}>Scheduled</option><option value="done"${j.status === 'done' ? ' selected' : ''}>Done</option></select></div><div><label>Date</label><input type="date" class="cdsD" value="${esc(j.at || '')}"${j.status === 'scheduled' ? ' disabled' : ''}></div><div><label>Time slot</label><select class="cdsT"${j.status === 'scheduled' ? ' disabled' : ''}><option value="">Choose slot</option>${SLOTS.map(x => `<option${x === j.slot ? ' selected' : ''}>${x}</option>`).join('')}</select></div>${j.status === 'scheduled' ? `<label style="margin:0 0 6px;display:flex;gap:5px;align-items:center;font-weight:400"><input type="checkbox" class="cdsR" style="width:auto"> Student asked to reschedule <span class="muted">(${j.resched || 0} of 2 used)</span></label><span class="muted" style="flex-basis:100%">Confirmed and locked. Tick the box to change the date or time.</span>` : (j.resched ? `<span class="muted">${j.resched} of 2 reschedules used</span>` : '')}<button class="btn secondary cdsB" style="margin:0">Save</button></div>` : `<div class="row"><div style="min-width:280px">${esc(j.label)}</div><span class="tag">${j.status === 'done' ? 'done' : 'waiting'}</span></div>`).join('')}<div class="err" id="cdsE"></div></div>
      <div class="card"><p class="muted" style="margin:0">Plan deliverables and dates are updated from the student's lead page (Leads, then open the student).</p></div>` : (d.status === 'approved' ? '<p class="muted">No plan was set on this student\'s access code, so there is no progress tracker.</p>' : '')}
      ${R ? `${(R.flags || []).length ? `<div class="card" style="border-color:#c26a00"><b>Check before approving:</b><ul>${R.flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : ''}
      ${['submitted', 'approved'].includes(d.status) ? `<div class="card"><div class="row"><div><label>Favourite career path (shown in the report)</label><select id="cdDF" class="cdw" style="min-width:320px">${favOpts}</select></div><div style="flex:1"><label>Note for the student (optional if approving; required if returning)</label><input id="cdDN" style="width:100%" value="${esc(d.note || '')}"></div></div>
        <div class="err" id="cdDE"></div><button class="btn" id="cdDA">${d.status === 'approved' ? 'Save changes' : 'Approve and open dashboard'}</button> ${d.status === 'submitted' ? '<button class="btn danger" id="cdDR">Return to student</button>' : ''}</div>` : ''}
      ${R && ['submitted', 'approved'].includes(d.status) ? `<div class="card"><h3 style="margin:0 0 4px">Final report from the Assessment Desk</h3>
        <p class="muted" style="margin:0 0 8px">${ri.replaced ? '<b>This report has been replaced</b> by ' + esc(ri.by || 'staff') + ' on ' + esc(String(ri.at || '').slice(0, 10)) + ' (' + esc(ri.note || '') + '). The student sees the final version everywhere: report, career analysis and dashboard. The original computed report is kept.' : 'Download the scores, refine them in the Assessment Desk, then upload the final data file here. The student then sees the final report everywhere (report, career analysis, dashboard). The original is kept and can be restored.'}</p>
        <div class="row" style="align-items:flex-end"><button class="btn secondary" id="cdXD" style="margin:0">Download data file</button><div><label>Final data file (.json)</label><input type="file" id="cdXF" accept=".json,application/json"></div><div style="flex:1;min-width:220px"><label>Why was it changed? (required)</label><input id="cdXN" style="width:100%" placeholder="e.g. after the Assessment Desk review"></div><button class="btn" id="cdXU" style="margin:0">Check and replace</button>${ri.replaced ? '<button class="btn danger" id="cdXR" style="margin:0">Restore the original</button>' : ''}</div>
        <div class="err" id="cdXE"></div></div>` : ''}
      <style>${window.DView.CSS}</style>${window.DView.report(R, d.student, { favourite: d.favourite, lib: d.lib, counsellor: d.counsellor, logo: d.logo || '/api/settings/logo' })}` : '<p class="muted">The student has not submitted yet.</p>'}</div>`;
    document.body.appendChild(m); document.getElementById('cdDX').onclick = () => m.remove();
    if (document.getElementById('cdXD')) {
      const xe = document.getElementById('cdXE'), xerr = e => { xe.style.color = ''; xe.textContent = e.message || String(e); };
      document.getElementById('cdXD').onclick = async () => { try { const f = await A('/detailed/' + id + '/export'), u = URL.createObjectURL(new Blob([JSON.stringify(f, null, 1)], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = 'NavaSetu-report-data-' + id + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); } catch (e) { xerr(e); } };
      document.getElementById('cdXU').onclick = async () => {
        xe.textContent = ''; const fl = document.getElementById('cdXF').files[0], note = document.getElementById('cdXN').value.trim();
        if (!fl) return xerr(new Error('Choose the final data file first.')); if (!note) return xerr(new Error('Please say why the report was changed.'));
        try {
          const file = JSON.parse(await fl.text()), chk = await A('/detailed/' + id + '/replace', J({ file, note, checkOnly: true }));
          const w = chk.warnings || []; if (!confirm((w.length ? 'The file is valid. Please read these points first:\n\n- ' + w.join('\n- ') + '\n\n' : 'The file is valid.\n\n') + 'Replace this student\'s report with the final one? The original is kept and can be restored.')) return;
          await A('/detailed/' + id + '/replace', J({ file, note })); alert('Done. The student now sees the final report.'); showDetailed(id);
        } catch (e) { xerr(e instanceof SyntaxError ? new Error('That file is not a valid data file.') : e); }
      };
      if (document.getElementById('cdXR')) document.getElementById('cdXR').onclick = async () => { if (!confirm('Restore the original computed report? The final version will be removed.')) return; try { await A('/detailed/' + id + '/restore-original', J({})); showDetailed(id); } catch (e) { xerr(e); } };
    }
    if (document.getElementById('cdDP')) document.getElementById('cdDP').onclick = () => { // opens the report alone in its own window, so the browser prints the report and not the page behind the pop-up
      const w = window.open('', '_blank'); if (!w) return alert('Please allow pop-ups to download the report.');
      const logo = d.logo || '/api/settings/logo', abs = u => /^(https?:|data:)/.test(u) ? u : location.origin + u;
      w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(d.student.name) + ' - Career report</title><base href="' + location.origin + '/"><style>body{margin:0;background:#fff}' + window.DView.CSS + '</style></head><body>' + window.DView.report(R, d.student, { favourite: d.favourite, lib: d.lib, counsellor: d.counsellor, logo: abs(logo) }) + '</body></html>');
      w.document.close(); setTimeout(() => w.print(), 700);
    };
    const act = async (action) => {
      const e = document.getElementById('cdDE'); e.textContent = '';
      try { await A('/detailed/' + id + '/review', J({ action, favourite: document.getElementById('cdDF').value, note: document.getElementById('cdDN').value })); m.remove(); window.refreshReportBadge(); ({ reportsRoot: window.loadReports, codesRoot: window.loadCodes }[rid] || window.loadCareer)(); }
      catch (x) { e.textContent = x.message; }
    };
    m.querySelectorAll('.cdsR').forEach(c => c.onchange = () => { const r = c.closest('[data-k]'); r.querySelector('.cdsD').disabled = r.querySelector('.cdsT').disabled = !c.checked; });
    m.querySelectorAll('.cddB').forEach(b => b.onclick = async () => {
      const row = b.closest('[data-i]'), e = document.getElementById('cddE'); e.textContent = '';
      try { await A('/detailed/' + id + '/deliverable', J({ i: Number(row.dataset.i), status: row.querySelector('.cddS').value, at: row.querySelector('.cddD').value })); b.textContent = 'Saved'; setTimeout(() => showDetailed(id), 600); }
      catch (x) { e.textContent = x.message; }
    });
    m.querySelectorAll('.cdsB').forEach(b => b.onclick = async () => {
      const row = b.closest('[data-k]'), e = document.getElementById('cdsE'); e.textContent = '';
      try { await A('/detailed/' + id + '/stage', J({ key: row.dataset.k, status: row.querySelector('.cdsS').value, at: row.querySelector('.cdsD').value, slot: row.querySelector('.cdsT').value, reschedule: !!(row.querySelector('.cdsR') && row.querySelector('.cdsR').checked) })); b.textContent = 'Saved'; setTimeout(() => showDetailed(id), 700); }
      catch (x) { e.textContent = x.message; }
    });
    if (document.getElementById('cdDA')) document.getElementById('cdDA').onclick = () => act('approve');
    if (document.getElementById('cdDR')) document.getElementById('cdDR').onclick = () => act('return');
  }
  async function vDetailed(part) {
    part = part || 'codes';
    const [q, c, pl] = await Promise.all([A('/detailed' + (st.dq ? '?status=' + st.dq : '')), A('/detailed/codes'), A('/detailed/plans/list')]);
    const html = `
    <div class="card"><h2>Create access codes</h2><p class="muted">For one client: choose <i>Separate single-use codes</i>, enter the client's name and mobile, and generate. When the client enters the code while registering, their details are captured against it and they continue as a paid client. School links are always paid, so a school does not need codes. Every detailed report waits for your review before the student can open it.</p>
      <div class="row"><div><label>Type</label><select id="dcM"><option value="unique">Separate single-use codes</option><option value="shared">One shared code (limited uses)</option></select></div>
      <div><label id="dcCl">How many codes</label><input id="dcN" type="number" min="1" value="1" style="width:90px"></div>
      <div><label>School (optional)</label><select id="dcS"><option value="">Individual student</option>${st.schools.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div>
      <div><label>Class</label><select id="dcC"><option value="">Any</option>${['VIII', 'IX', 'X', 'XI', 'XII'].map(x => `<option>${x}</option>`).join('')}</select></div>
      <div><label>Plan</label><select id="dcP" class="cdw" style="min-width:210px"></select></div>
      <div><label>Section</label><input id="dcSe" style="width:70px" maxlength="5"></div>
      <div><label>Client name</label><input id="dcCn" style="width:150px" maxlength="60" placeholder="optional"></div>
      <div><label>Client mobile</label><input id="dcCm" style="width:120px" maxlength="10" inputmode="numeric" placeholder="optional"></div>
      <div><label>Note</label><input id="dcNo" style="width:170px" placeholder="e.g. paid Rs ..., receipt no."></div>
      <button class="btn" id="dcGo" style="margin:0">Generate</button></div><div class="err" id="dcE"></div><div id="dcOut"></div></div>
    <div class="card"><h2>Reports to review</h2><div class="row"><div><label>Status</label><select id="dqS"><option value="">All</option>${['submitted', 'approved', 'returned', 'draft'].map(x => `<option${st.dq === x ? ' selected' : ''}>${x}</option>`).join('')}</select></div></div>
      <div class="scroll"><table><thead><tr><th>Submitted</th><th>Student</th><th>Class</th><th>School</th><th>Status</th><th>Checks</th><th></th></tr></thead><tbody>
      ${q.items.map(i => `<tr><td>${i.submittedAt ? fmtD(i.submittedAt) : '-'}</td><td><b>${esc(i.student)}</b><div class="muted">${esc(i.parent)} ${esc(i.mobile)}</div></td><td>${esc(i.classLabel)}</td><td>${esc(i.school)}</td><td><span class="tag ${i.status}">${i.status === 'submitted' ? 'to review' : i.status}</span></td><td>${i.flags.length ? '<span style="color:#c26a00">' + i.flags.length + ' flag(s)</span>' : ''}</td><td><button class="btn secondary dcOpen" data-id="${i.id}" style="margin:0;padding:.25rem .6rem">${i.status === 'submitted' || (i.status === 'approved' && !i.reviewed) ? 'Review' : 'Open'}</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nothing yet.</td></tr>'}</tbody></table></div></div>
    <div class="card"><h2>Codes issued</h2><div class="scroll"><table><thead><tr><th>Code</th><th>For</th><th>Plan</th><th>Used</th><th>Used by</th><th>Status</th><th>Created</th><th>Note</th><th></th></tr></thead><tbody>
      ${c.codes.map(x => `<tr><td><code>${esc(x.code)}</code></td><td>${esc(x.school)} ${esc(x.classLabel)} ${esc(x.section)}</td><td>${esc(x.plan)}</td><td>${x.uses}/${x.maxUses}</td><td>${esc(x.usedBy)}</td><td><span class="tag">${x.status}</span></td><td>${fmtD(x.createdAt)}</td><td>${esc(x.note)}</td><td><button class="btn secondary dcRev" data-id="${x.id}" data-s="${x.status === 'revoked' ? 'issued' : 'revoked'}" style="margin:0;padding:.2rem .5rem">${x.status === 'revoked' ? 'Restore' : 'Revoke'}</button> <button class="btn secondary danger dcDel" data-id="${x.id}" style="margin:0;padding:.2rem .5rem">Delete</button></td></tr>`).join('') || '<tr><td colspan="9" class="muted">No codes yet.</td></tr>'}</tbody></table></div></div>`;
    const fillPlans = () => { const c = $('#dcC').value, list = pl.plans.filter(p => !c || p.classes.includes(c)); $('#dcP').innerHTML = '<option value="">Choose a plan</option>' + list.map(p => `<option value="${p.key}">${esc(p.name)}${c ? '' : ' (Class ' + p.classes.join('/') + ')'}</option>`).join(''); };
    const cards = html.split(/(?=<div class="card"><h2>)/), pick = h => cards.filter(c => c.startsWith('<div class="card"><h2>' + h)).join('');
    $('#cdBody').innerHTML = part === 'review' ? pick('Reports to review') : pick('Create access codes') + pick('Codes issued');
    if (part === 'codes') {
    fillPlans(); $('#dcC').onchange = fillPlans;
    const sync = () => { const sh = $('#dcM').value === 'shared'; $('#dcCl').textContent = sh ? 'Max students' : 'How many codes'; }; $('#dcM').onchange = sync;
    }
    if (part === 'review') $('#dqS').onchange = () => { st.dq = $('#dqS').value; vDetailed('review'); };
    $$('.dcDel').forEach(b => b.onclick = async () => { try { if (await permDelete('/master/codes/' + b.dataset.id, 'Delete this access code?')) vDetailed(part); } catch (e) { alert(e.message); } });
    $$('.dcOpen').forEach(b => b.onclick = () => showDetailed(Number(b.dataset.id)));
    $$('.dcRev').forEach(b => b.onclick = async () => { try { await api('/career/admin/detailed/codes/' + b.dataset.id, { method: 'PATCH', body: JSON.stringify({ status: b.dataset.s }) }); vDetailed(part); } catch (e) { alert(e.message); } });
    if (part === 'codes') $('#dcGo').onclick = async () => {
      $('#dcE').textContent = '';
      const shared = $('#dcM').value === 'shared', n = Number($('#dcN').value) || 1;
      if (!$('#dcP').value) { $('#dcE').textContent = 'Please choose the plan this client has taken.'; return; }
      try {
        const r = await A('/detailed/codes', J({ mode: $('#dcM').value, count: shared ? 1 : n, maxUses: shared ? n : 1, schoolId: $('#dcS').value, classLabel: $('#dcC').value, planKey: $('#dcP').value, section: $('#dcSe').value, note: [$('#dcCn').value.trim() && 'For ' + $('#dcCn').value.trim(), $('#dcCm').value.trim(), $('#dcNo').value.trim()].filter(Boolean).join(' · ') }));
        const txt = r.codes.join('\n');
        $('#dcOut').innerHTML = `<p><b>${r.codes.length} code(s) created.</b> ${shared ? 'This one code works for up to ' + r.maxUses + ' students.' : ''}</p><textarea readonly rows="${Math.min(10, r.codes.length + 1)}" style="width:100%;font-family:monospace">${esc(txt)}</textarea><button class="btn secondary" id="dcCp">Copy</button> <button class="btn secondary" id="dcCsv">Download CSV</button>`;
        $('#dcCp').onclick = () => navigator.clipboard.writeText(txt);
        $('#dcCsv').onclick = () => { const b = new Blob(['Code\n' + txt], { type: 'text/csv' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'navasetu-codes.csv'; a.click(); };
      } catch (e) { $('#dcE').textContent = e.message; }
    };
  }

  /* ---------- Toolbox: search, quick links, every resource, exam site checks ---------- */
  const LK = 'https://navasetu.edumilestones.com';
  const TB_LINKS = [
    ['Career library', 'Facts on 1000+ careers: salary, growth, eligibility, pathways. The same library students see.', LK + '/global-career-library/'],
    ['Career boosters', 'Courses, skills and certifications students can add to a career plan.', LK + '/career-boosters/'],
    ['India online admissions', 'One platform for college applications in India.', LK + '/login/global-admissions/'],
    ['Study abroad', 'Applications and country guides for 22+ countries.', LK + '/abroad-studies/'],
    ['Overseas MBBS', 'Overseas medical programmes (new).', 'https://careertest.edumilestones.com/overseas-mbbs/?channel_id=NDk3Mg=='],
    ['Book a counselling session', 'Dr Vibhuti Jasrotia\'s booking page.', LK + '/career-counsellor/Dr-Vibhuti-Jasrotia'],
    ['NavaSetu website', 'Programmes, contact and news.', 'https://www.navasetu.online']
  ];
  const OFFICIAL = [['NTA exams (CUET, JEE Main, NEET, JIPMAT)', 'https://nta.ac.in/'], ['UPSC active examinations', 'https://www.upsc.gov.in/active-examinations/'], ['NIRF India Rankings', 'https://www.nirfindia.org/'], ['Consortium of NLUs (CLAT)', 'https://consortiumofnlus.ac.in'], ['NMIMS NPAT', 'https://npat.nmims.edu'], ['IIM Indore (IPMAT)', 'https://iimidr.ac.in'], ['IIM Rohtak (IPMAT)', 'https://www.iimrohtak.ac.in'], ['Symbiosis SET', 'https://www.set-test.org']];
  const kindTag = t => `<span class="tag ${/Exam|Guide/.test(t) ? 'approved' : /resource/i.test(t) ? 'pending' : 'open'}">${esc(t)}</span>`;
  async function vToolSearch() {
    $('#cdBody').innerHTML = `<div class="card"><h2 style="margin:0 0 4px">Search NavaSetu material</h2><p class="muted" style="margin:0 0 10px">Ask in plain words, for example "entrance exams for BBA marketing", "NPAT 2027 dates" or "colleges that accept CLAT besides NLUs". It searches the NavaSetu guides, the exam list with official links, careers and Career Library facts, resources and EduWatch. It finds and quotes; it does not write answers. Uploaded files are searched by title and note only.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><input id="tbQ" maxlength="120" style="flex:1;min-width:220px" placeholder="What do you want to find?" autofocus><button class="btn" id="tbGo" style="margin:0">Search</button></div><div id="tbOut" style="margin-top:12px"></div></div>`;
    const go = async () => {
      const q = $('#tbQ').value.trim(), out = $('#tbOut'); if (q.length < 2) { out.innerHTML = '<p class="muted">Type at least two letters.</p>'; return; }
      out.innerHTML = '<p class="muted">Searching...</p>';
      try {
        const d = await A('/toolbox/search?q=' + encodeURIComponent(q));
        out.innerHTML = d.results.length ? d.results.map(r => `<div style="padding:10px 0;border-bottom:1px solid #e6e9f5">${kindTag(r.type)} <b>${esc(r.title)}</b><div style="font-size:.88rem;margin-top:3px;white-space:pre-line">${esc(r.snippet)}</div>${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener" style="font-size:.84rem">${esc(r.linkText || 'Open')}</a>` : ''}${r.resourceId ? `<button class="btn secondary tbOpen" data-id="${r.resourceId}" style="margin:4px 0 0;padding:.2rem .6rem">Open file</button>` : ''}</div>`).join('')
          : '<p class="muted">Nothing found in NavaSetu material. Try other words, or check the Career library and official sites in Quick links.</p>';
        $$('.tbOpen').forEach(b => b.onclick = () => openTeamRes(b.dataset.id));
      } catch (e) { out.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
    };
    $('#tbGo').onclick = go; $('#tbQ').onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  async function vToolLinks() {
    const ex = window.NSEXAMS ? NSEXAMS.all : [];
    $('#cdBody').innerHTML = `<div class="card"><h2 style="margin:0 0 8px">Quick links</h2><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px">${TB_LINKS.map(([n, d, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener" style="display:block;text-decoration:none;border:1px solid #dde1f3;border-radius:10px;padding:12px;color:inherit;background:#fff"><b style="color:#1F2F5C">${esc(n)}</b><div class="muted" style="font-size:.84rem;margin-top:3px">${esc(d)}</div></a>`).join('')}</div></div>
      <div class="card"><h2 style="margin:0 0 8px">Official exam and ranking sites</h2><p class="muted" style="margin:0 0 6px">Always confirm dates here before telling a family.</p><div style="display:flex;flex-wrap:wrap;gap:8px">${OFFICIAL.map(([n, u]) => `<a class="btn secondary" href="${esc(u)}" target="_blank" rel="noopener" style="margin:0;text-decoration:none">${esc(n)}</a>`).join('')}</div></div>
      ${ex.length ? `<div class="card"><h2 style="margin:0 0 8px">Every exam in the app</h2><div class="scroll"><table><thead><tr><th>Exam</th><th>When</th><th>Streams</th><th></th></tr></thead><tbody>${ex.map(x => `<tr><td><b>${esc(x.n)}</b></td><td>${esc(x.w)}</td><td>${esc(NSEXAMS.needs(x))}</td><td><a href="${esc(x.u)}" target="_blank" rel="noopener">Official site</a></td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  }
  async function vToolRes() {
    const d = await A('/resources'), kb = r => Math.max(1, Math.round(r.size / 1024));
    $('#cdBody').innerHTML = `<div class="card"><h2 style="margin:0 0 4px">All resources</h2><p class="muted" style="margin:0 0 8px">Everything students can open, plus the counsellor-only files. Open a file to view or forward it. ${isAdmin() ? 'Upload or remove files under EduWatch and Resources.' : ''}</p><div class="scroll"><table><thead><tr><th>Added</th><th>Title</th><th>For</th><th>Size</th><th></th></tr></thead><tbody>${d.resources.map(r => `<tr><td>${fmtD(r.at)}</td><td><b>${esc(r.title)}</b>${r.description ? `<div class="muted">${esc(r.description)}</div>` : ''}</td><td>${(r.audience || 'all') === 'team' ? '<span class="tag pending">Counsellors only</span>' : '<span class="tag approved">Students and counsellors</span>'}</td><td>${kb(r)} KB</td><td><button class="btn secondary cdropen" data-id="${r.id}" style="margin:0;padding:.25rem .6rem">Open</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">No resources yet.</td></tr>'}</tbody></table></div></div>`;
    $$('.cdropen').forEach(b => b.onclick = () => openTeamRes(b.dataset.id));
  }
  window.loadToolbox = function () {
    const tabs = [['search', 'Search'], ['links', 'Quick links'], ['res', 'All resources']];
    return frame('toolboxRoot', tabs, st.tbTab, 'tbTab', { reload: window.loadToolbox, search: vToolSearch, links: vToolLinks, res: vToolRes, });
  };

  /* ---------- live check of the official exam websites ---------- */
  async function vExamWatch() {
    const d = await A('/exam-watch'), rows = d.rows, bad = rows.filter(r => r.reviewStatus === 'review'), down = rows.filter(r => !r.ok);
    const when = x => x ? new Date(x).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'not yet';
    $('#cdBody').innerHTML = `<div class="card"><h2 style="margin:0 0 4px">Exam site checks</h2><p class="muted" style="margin:0 0 10px">Once a day the app opens the official page of every exam it shows students and notes the dates printed there. If those dates change, the exam is marked <b>Review</b> and students see "check the official site" beside it until you confirm. The app cannot read the notice for you: open the page, update the dates in the app if they changed, then press Confirmed. Pages that block automatic visits show "Could not open": check those by hand.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><b>${rows.length}</b> exams watched · <b style="color:#9F1239">${bad.length}</b> to review · <b style="color:#92400E">${down.length}</b> could not be opened ${isAdmin() ? '<button class="btn" id="ewRun">' + (d.running ? 'Checking now...' : 'Check now') + '</button>' : ''}<span class="cdmsg muted" id="ewMsg"></span></div>
      <div class="scroll"><table><thead><tr><th>Exam</th><th>Status</th><th>Dates printed on the page</th><th>Last checked</th><th></th></tr></thead><tbody>${rows.map(r => `<tr data-id="${esc(r.id)}"><td><b>${esc(r.name)}</b><br><a href="${esc(r.url)}" target="_blank" rel="noopener">Open official page</a></td>
        <td>${r.reviewStatus === 'review' ? '<span class="tag closed">Review: dates changed ' + esc(when(r.changedAt)) + '</span>' : r.ok ? '<span class="tag approved">Opened</span>' : '<span class="tag pending">Could not open</span>'}${r.note ? '<div class="muted" style="font-size:.78rem">' + esc(r.note) + '</div>' : ''}${r.reviewedBy ? '<div class="muted" style="font-size:.78rem">Confirmed by ' + esc(r.reviewedBy) + '</div>' : ''}</td>
        <td style="max-width:320px;font-size:.82rem">${esc(r.dates || 'no dates found on the page')}${r.maxYear ? '<div class="muted">Latest year on page: ' + r.maxYear + '</div>' : ''}</td><td>${esc(when(r.checkedAt))}</td>
        <td>${r.reviewStatus === 'review' ? '<button class="btn secondary ewOk">Confirmed</button>' : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No check has run yet. An admin can press Check now.</td></tr>'}</tbody></table></div></div>`;
    const run = $('#ewRun'); if (run) run.onclick = async () => { run.disabled = true; $('#ewMsg').textContent = 'Started. This takes a minute or two. Reopen this tab to see the result.'; try { await A('/exam-watch/run', { method: 'POST', body: '{}' }); } catch (e) { $('#ewMsg').textContent = e.message; } };
    $$('.ewOk').forEach(b => b.onclick = async () => { try { await A('/exam-watch/' + encodeURIComponent(b.closest('tr').dataset.id) + '/reviewed', { method: 'POST', body: '{}' }); vExamWatch(); } catch (e) { $('#ewMsg').textContent = e.message; } });
  }

  window.loadStaffProfiles = sel => vCounsellors(sel);
  async function vCounsellors(sel) {
    const root = $(sel), d = await A('/counsellor-profiles');
    root.innerHTML = `<div class="card"><h2 style="margin:0 0 4px">Counsellor photos</h2><p class="muted" style="margin:0 0 10px">A student sees the photo, name, title and mobile of the counsellor assigned to them (set in Student leads). With no photo they see the NavaSetu logo; with no counsellor assigned they see the NavaSetu team. NavaSetu's own numbers 8448835109 and 8556840001 always show as alternates.</p>
      <div class="scroll"><table><thead><tr><th>Photo</th><th>Name</th><th>Title shown to students</th><th>Mobile and WhatsApp</th><th></th></tr></thead><tbody>
      ${d.staff.map(u => `<tr data-id="${u.id}"><td><div style="width:56px;height:56px;border-radius:50%;overflow:hidden;background:#ece7d3;border:2px solid #D4AF37">${u.photo ? `<img class="cdph" src="${esc(u.photo)}" style="width:100%;height:100%;object-fit:cover">` : '<span class="muted" style="display:block;text-align:center;padding-top:18px;font-size:.7rem">none</span>'}</div></td>
        <td><b>${esc(u.name)}</b><div class="muted">${esc(u.email)}</div></td>
        <td><input class="cdttl" value="${esc(u.title)}" placeholder="Career Counsellor, NavaSetu" maxlength="80" style="width:260px"></td>
        <td><input class="cdph2" value="${esc(u.phone || '')}" placeholder="10-digit mobile" inputmode="numeric" maxlength="14" style="width:140px"></td>
        <td><input type="file" class="cdfile" accept="image/*" style="width:190px"> <button class="btn cdsv" style="margin:0;padding:.3rem .8rem">Save</button> ${u.photo ? '<button class="btn secondary cdrm" style="margin:0;padding:.3rem .8rem">Remove photo</button>' : ''}<div class="err cdmsg"></div></td></tr>`).join('')}
      </tbody></table></div></div>`;
    root.querySelectorAll('tr[data-id]').forEach(tr => {
      const id = tr.dataset.id, msg = tr.querySelector('.cdmsg'), put = async body => { try { await A('/counsellor-profiles/' + id, { method: 'PUT', body: JSON.stringify(body) }); vCounsellors(sel); } catch (e) { msg.textContent = e.message; } };
      tr.querySelector('.cdsv').onclick = async () => { const f = tr.querySelector('.cdfile').files[0], title = tr.querySelector('.cdttl').value, phone = tr.querySelector('.cdph2').value; try { if (f) { const ph = await shrink(f); if (!ph) return; put({ title, phone, photo: ph }); } else put({ title, phone }); } catch (e) { msg.textContent = e.message; } };
      const rm = tr.querySelector('.cdrm'); if (rm) rm.onclick = () => put({ title: tr.querySelector('.cdttl').value, phone: tr.querySelector('.cdph2').value, photo: '' });
    });
  }

  /* ---------- eduWatch: latest education updates on every student dashboard ---------- */
  async function vUpdates() {
    const d = await A('/updates'), ed = await fetch('/api/career/eduwatch/edition').then(r => r.json()).catch(() => ({})), CATS = ['Exam', 'Scholarship', 'Admissions', 'Career', 'Policy'];
    $('#cdBody').innerHTML = `<div class="card"><h2 style="margin:0 0 4px">EduWatch edition for download</h2><p class="muted" style="margin:0 0 10px">Every student, free or with a plan, gets a Download button for this PDF. Paste a share link (a Google Drive link set to "anyone with the link" works) and the title, once a month. Clear the link to hide the button. The WhatsApp channel link adds a "Get it on WhatsApp" button.</p>
      <div class="row" style="margin-bottom:10px"><div><label>Upload the PDF from this computer <span class="muted">(up to 10 MB)</span></label><input type="file" id="cdepdf" accept="application/pdf"></div><button class="btn" id="cdeup" style="margin:0">Upload PDF</button>${ed.link && ed.link.startsWith('/api/') ? '<span class="tag open">PDF uploaded</span>' : ''}</div>
      <p class="muted" style="margin:0 0 8px">Or paste a link instead. A file path such as /Users/... will not work, because students cannot open files on your computer.</p>
      <div class="row"><div><label>Title</label><input id="cdet" maxlength="120" style="width:230px" value="${esc(ed.title || '')}" placeholder="EduWatch · January 2027"></div><div><label>PDF link</label><input id="cdel" style="width:300px" value="${esc(ed.link || '')}" placeholder="https://"></div><div><label>WhatsApp channel link</label><input id="cdec" style="width:260px" value="${esc(ed.channel || '')}" placeholder="https://whatsapp.com/channel/..."></div><button class="btn" id="cdesv" style="margin:0">Save</button></div><div class="err" id="cdeerr"></div></div>
      <div class="card"><h2 style="margin:0 0 4px">EduWatch updates</h2><p class="muted" style="margin:0 0 10px">The latest six published updates show on every student's dashboard. Always check dates on the official site before posting.</p>
      <div class="row"><div><label>Category</label><select id="cduc">${CATS.map(c => `<option>${c}</option>`).join('')}</select></div><div><label>Update</label><input id="cdut" maxlength="160" style="width:380px" placeholder="e.g. Board exam date sheets announced"></div><div><label>Official link (optional)</label><input id="cdul" style="width:260px" placeholder="https://"></div><button class="btn" id="cdusv" style="margin:0">Post update</button></div><div class="err" id="cduerr"></div></div>
      <div class="card"><div class="scroll"><table><thead><tr><th>Posted</th><th>Category</th><th>Update</th><th></th></tr></thead><tbody>
      ${d.updates.map(u => `<tr><td>${fmtD(u.at)}</td><td><span class="tag">${esc(u.category)}</span></td><td>${esc(u.title)}${u.link ? ` <a href="${esc(u.link)}" target="_blank" rel="noopener">link</a>` : ''}</td><td><button class="btn danger cdudel" data-id="${u.id}" style="margin:0;padding:.25rem .6rem">Delete</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No updates yet.</td></tr>'}</tbody></table></div></div>`;
    $('#cdeup').onclick = async () => {
      const f = $('#cdepdf').files[0], er = $('#cdeerr'); er.style.color = ''; if (!f) { er.textContent = 'Choose a PDF first.'; return; }
      if (f.size > 10 * 1024 * 1024) { er.textContent = 'That PDF is over 10 MB. Compress it first, or use a Google Drive link.'; return; }
      try { const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Could not read the file.')); r.readAsDataURL(f); });
        await A('/eduwatch/upload', J({ name: f.name, data, title: $('#cdet').value })); vUpdates(); }
      catch (e) { er.textContent = e.message; }
    };
    $('#cdesv').onclick = async () => { try { await A('/eduwatch/edition', J({ title: $('#cdet').value, link: $('#cdel').value, channel: $('#cdec').value })); $('#cdeerr').style.color = '#1f7a55'; $('#cdeerr').textContent = 'Saved.'; } catch (e) { $('#cdeerr').style.color = ''; $('#cdeerr').textContent = e.message; } };
    $('#cdusv').onclick = async () => { try { await A('/updates', J({ category: $('#cduc').value, title: $('#cdut').value, link: $('#cdul').value })); vUpdates(); } catch (e) { $('#cduerr').textContent = e.message; } };
    $$('.cdudel').forEach(b => b.onclick = async () => { try { if (await permDelete('/career/admin/updates/' + b.dataset.id, 'Delete this EduWatch update?')) vUpdates(); } catch (e) { alert(e.message); } });
  }


  /* ---------- resources: PDFs students see in real time, with a New capsule and a bell notice ---------- */
  async function openTeamRes(id) { const r = await fetch('/api/career/admin/resources/' + id + '/file', { headers: { Authorization: 'Bearer ' + token } }); if (!r.ok) return alert('Could not open the file.'); const b = await r.blob(); window.open(URL.createObjectURL(b), '_blank'); }
  async function vResources(aud) {
    aud = aud === 'team' ? 'team' : 'all'; const team = aud === 'team', d = await A('/resources'); d.resources = d.resources.filter(r => (r.audience || 'all') === aud);
    const intro = team
      ? 'For counsellors only. Students never see these and no notice goes to their bell. Upload a PDF or an image (PNG or JPG), up to 10 MB, for example the plan brochures to forward on WhatsApp.'
      : 'Upload a PDF (up to 10 MB). It appears at once in every student\'s Resources tab with a green "New" capsule until they open it, and a notice goes to their bell.';
    const form = isAdmin() ? `<div class="card"><h2 style="margin:0 0 4px">${team ? 'Add a team resource' : 'Add a resource for students'}</h2><p class="muted" style="margin:0 0 10px">${intro}</p>
      <div class="row"><div><label>Title <span class="muted">(optional, the file name is used if empty)</span></label><input id="cdrt" maxlength="140" style="width:280px" placeholder="${team ? 'e.g. Foundation Builder brochure' : 'e.g. Class XII career planning guide'}"></div><div><label>Short note (optional)</label><input id="cdrd" maxlength="300" style="width:300px" placeholder="One line about what is inside"></div><div><label>${team ? 'PDF or image' : 'PDF file'}</label><input type="file" id="cdrf" accept="${team ? 'application/pdf,image/png,image/jpeg' : 'application/pdf'}"></div><button class="btn" id="cdrsv" style="margin:0">Upload</button></div><div class="err" id="cdrerr"></div></div>`
      : `<div class="card"><p class="muted" style="margin:0">${intro.split('Upload')[0]}Open a file to view or forward it.</p></div>`;
    const kb = r => Math.max(1, Math.round(r.size / 1024));
    $('#cdBody').innerHTML = form + `<div class="card"><div class="scroll"><table><thead><tr><th>Added</th><th>Title</th><th>Size</th><th></th></tr></thead><tbody>
      ${d.resources.map(r => `<tr><td>${fmtD(r.at)}</td><td><b>${esc(r.title)}</b>${r.description ? `<div class="muted">${esc(r.description)}</div>` : ''}</td><td>${kb(r)} KB</td><td><button class="btn secondary cdropen" data-id="${r.id}" style="margin:0;padding:.25rem .6rem">Open</button> ${isAdmin() ? `<button class="btn danger cdrdel" data-id="${r.id}" style="margin:0;padding:.25rem .6rem">Delete</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nothing here yet.</td></tr>'}</tbody></table></div></div>`;
    $$('.cdropen').forEach(b => b.onclick = () => openTeamRes(b.dataset.id));
    if ($('#cdrsv')) $('#cdrsv').onclick = async () => {
      const f = $('#cdrf').files[0], er = $('#cdrerr'), say = (t, ok) => { er.style.cssText = 'margin-top:8px;padding:8px 10px;border-radius:8px;font-weight:600;background:' + (ok ? '#E7F5EF;color:#1E6B57' : '#FCE9E6;color:#9F1239'); er.textContent = t; };
      if (!f) { say('Choose a file first (use the "Choose File" button), then press Upload.'); return; }
      if (f.size > 10 * 1024 * 1024) { say('That file is over 10 MB. Compress it first (for example at ilovepdf.com).'); return; }
      const title = $('#cdrt').value.trim() || f.name.replace(/\.(pdf|png|jpe?g)$/i, '').replace(/[_-]+/g, ' ').trim();
      try { $('#cdrsv').disabled = true; say('Uploading ' + f.name + '. Please wait...', true); const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Could not read the file.')); r.readAsDataURL(f); });
        await A('/resources', J({ title, description: $('#cdrd').value, name: f.name, data, audience: aud })); await vResources(aud); const e2 = $('#cdrerr'); if (e2) { e2.style.cssText = 'margin-top:8px;padding:8px 10px;border-radius:8px;font-weight:600;background:#E7F5EF;color:#1E6B57'; e2.textContent = 'Uploaded: "' + title + '". ' + (team ? 'Counsellors can see it now.' : 'Students can see it now.'); } }
      catch (e) { say('Upload failed: ' + e.message); $('#cdrsv').disabled = false; }
    };
    $$('.cdrdel').forEach(b => b.onclick = async () => { try { if (await permDelete('/career/admin/resources/' + b.dataset.id, 'Delete this resource? ' + (team ? 'Counsellors' : 'Students') + ' will no longer see it.')) vResources(aud); } catch (e) { alert(e.message); } });
  }

  /* ---------- schools ---------- */
  function vSchools() {
    const link = c => location.origin + '/career.html?school=' + c;
    $('#cdBody').innerHTML = `
    ${isAdmin() ? `<div class="card"><h2>Add a school</h2>
      <div class="row"><div><label>School name</label><input id="cdn" style="width:260px"></div><div><label>City</label><input id="cdc" style="width:140px"></div><div><label>School code (e.g. APSDK)</label><input id="cdcode" style="width:120px" maxlength="12" placeholder="auto"></div><div><label>Fee per student (Rs, incl. GST)</label><input id="cdfee" type="number" min="0" style="width:130px"></div></div>
      <label>Students per class (optional, used for participation %)</label>
      <div class="row">${E.CLASSES.map(c => `<div><label style="margin:0">${c}</label><input type="number" min="0" class="cdhc" data-c="${c}" style="width:80px"></div>`).join('')}</div>
      <div class="err" id="cdserr"></div><button class="btn" id="cdadd">Create school</button></div>` : ''}
    ${st.schools.map(s => `<div class="card">
      <div class="row"><h2 style="margin:0">${esc(s.name)}</h2><span class="tag ${s.isOpen ? 'open' : 'closed'}">${s.isOpen ? 'Open' : 'Closed'}</span><span class="muted">${esc(s.city || '')}</span>
        <span class="muted" style="margin-left:auto">${s.counts.pending} pending · ${s.counts.approved} approved · ${s.counts.held} held</span></div>
      <p class="muted" style="margin:8px 0 2px">Single link for the whole school (students choose their class while registering):</p><div class="link">${esc(link(s.code))}</div>
      <div style="margin-top:10px"><b>Students per class and class-wise links</b>
        <div class="scroll" style="max-height:none;margin-top:6px"><table><thead><tr><th>Class</th><th>Students</th><th>Joined</th><th>Class link</th></tr></thead><tbody>${E.CLASSES.map(c => { const n = (s.headcount || {})[c] || 0, j = (s.joined || {})[c] || 0; return `<tr><td>${c}</td><td>${isAdmin() ? `<input type="number" min="0" class="cdhcs" data-id="${s.id}" data-c="${c}" value="${n || ''}" style="width:80px">` : (n || '-')}</td><td>${n ? j + ' of ' + n + bar(Math.min(100, Math.round(j * 100 / n))) : (j || '-')}</td><td>${n ? `<span class="link" style="font-size:.72rem">${esc(link(s.code) + '&class=' + c)}</span>` : '<span class="muted">set the student count first</span>'}</td></tr>`; }).join('')}</tbody></table></div>
        <div class="row" style="margin-top:8px">${isAdmin() ? `<button class="btn secondary cdhcsave" data-id="${s.id}" style="margin:0">Save student counts</button>` : ''}<button class="btn cdmsg1" data-id="${s.id}" style="margin:0">Message the school: single link</button><button class="btn secondary cdgodash" data-id="${s.id}" style="margin:0">Open school dashboard</button><button class="btn secondary cdmsgN" data-id="${s.id}" style="margin:0">Message the school: class-wise links</button></div></div>

      ${isAdmin() ? `<div class="row" style="margin-top:8px"><div><label>Fee per student (Rs, incl. GST). Used as the credit when a student upgrades.</label><input type="number" min="0" class="cdfeeS" data-id="${s.id}" style="width:130px" value="${s.feePerStudent == null ? '' : s.feePerStudent}"></div><button class="btn secondary cdfeesave" data-id="${s.id}" style="margin:0">Save fee</button></div><div class="row" style="margin-top:6px"><div><label>School code (short, shows in links and Student IDs)</label><input class="cdcodeS" data-id="${s.id}" maxlength="12" style="width:130px;text-transform:uppercase" value="${esc(s.code)}"></div><button class="btn secondary cdcodesave" data-id="${s.id}" style="margin:0">Save code</button><span class="muted">IDs look like <b>NS-${esc(s.code)}-0001</b>. Changing the code changes the student link, so send the new link to the school.</span></div>
      <details class="cdpay" data-id="${s.id}" style="margin-top:8px"><summary style="cursor:pointer;font-weight:600">School payments</summary><div class="cdpayb muted" style="margin-top:6px">Loading...</div></details>` : ''}
      ${isAdmin() ? `<div class="row" style="margin-top:8px">
        <div><label>Parental consent confirmed by (name and role at school)</label><input class="cdby" data-id="${s.id}" style="width:280px" value="${esc(s.consentBy || '')}"></div>
        <div><label>Note (e.g. circular no. / date)</label><input class="cdnote" data-id="${s.id}" style="width:240px" value="${esc(s.consentNote || '')}"></div>
        <button class="btn secondary cdsavec" data-id="${s.id}" style="margin:0">Save consent</button></div>` : ''}
      <p class="muted">${s.consentAt ? 'Consent recorded ' + fmtD(s.consentAt) + (s.consentBy ? ' (' + esc(s.consentBy) + ')' : '') + '.' : 'Consent not recorded yet. The activity cannot be opened without it.'}</p>
      ${isAdmin() ? `<div class="row"><button class="btn cdtoggle" data-id="${s.id}" data-open="${s.isOpen ? 0 : 1}" style="margin:0">${s.isOpen ? 'Close activity' : 'Open activity'}</button>
        <button class="btn danger cddelsch" data-id="${s.id}" data-name="${esc(s.name)}" style="margin:0">Delete school and all data</button></div>` : ''}
    </div>`).join('') || '<div class="card muted">No schools yet.</div>'}`;
    if ($('#cdadd')) $('#cdadd').onclick = async () => {
      const hc = {}; $$('.cdhc').forEach(i => { if (i.value) hc[i.dataset.c] = Number(i.value); });
      try { await A('/schools', J({ name: $('#cdn').value, city: $('#cdc').value, code: $('#cdcode').value, feePerStudent: $('#cdfee').value, headcount: hc })); window.loadCareer(); } catch (e) { $('#cdserr').textContent = e.message; }
    };
    $$('.cdfeesave').forEach(b => b.onclick = async () => { const id = b.dataset.id; try { await A('/schools/' + id, { method: 'PATCH', body: JSON.stringify({ feePerStudent: $(`.cdfeeS[data-id="${id}"]`).value }) }); b.textContent = 'Saved'; } catch (e) { alert(e.message); } });
    $$('.cdcodesave').forEach(b => b.onclick = async () => { const id = b.dataset.id, v = $(`.cdcodeS[data-id="${id}"]`).value; if (!confirm('Change the school code to ' + v.toUpperCase() + '? The old student link will stop working and existing Student IDs of this school will change.')) return; try { await A('/schools/' + id, { method: 'PATCH', body: JSON.stringify({ code: v }) }); window.loadCareer(); } catch (e) { alert(e.message); } });
    $$('.cdpay').forEach(d => d.addEventListener('toggle', () => { if (d.open) loadSchoolPay(d); }));
    $$('.cdhcsave').forEach(b => b.onclick = async () => { const id = b.dataset.id, hc = {}; $$(`.cdhcs[data-id="${id}"]`).forEach(i => { if (i.value) hc[i.dataset.c] = Number(i.value); }); try { await A('/schools/' + id, { method: 'PATCH', body: JSON.stringify({ headcount: hc }) }); window.loadCareer(); } catch (e) { alert(e.message); } });
    const schoolCtx = (id, many) => { const sc = st.schools.find(x => String(x.id) === String(id)), hc = sc.headcount || {}, cls = E.CLASSES.filter(c => hc[c] > 0), lk = link(sc.code), total = cls.reduce((a, c) => a + hc[c], 0), done = cls.reduce((a, c) => a + ((sc.joined || {})[c] || 0), 0);
      return { school: sc.name, schoolId: sc.id, link: lk, links: (cls.length ? cls : E.CLASSES).map(c => 'Class ' + c + ': ' + lk + '&class=' + c).join('\n'), classes: (cls.length ? cls : E.CLASSES).join(', '), total: total || '', done: total ? done : '', date: '' }; };
    const sendMsg = (b, pick) => { try { if (!window.NSOps) throw new Error('The message tool did not load. Please refresh the page (Cmd+Shift+R).'); window.NSOps.compose({ category: 'school', pick, ctx: schoolCtx(b.dataset.id) }).catch(e => alert(e.message)); } catch (e) { alert(e.message); } };
    $$('.cdgodash').forEach(b => b.onclick = () => { st.schoolId = b.dataset.id; st.tab = 'dash'; window.loadCareer(); });
    $$('.cdmsg1').forEach(b => b.onclick = () => sendMsg(b, 'School: send the student link (single link)'));
    $$('.cdmsgN').forEach(b => b.onclick = () => sendMsg(b, 'School: send class-wise links'));
    $$('.cdsavec').forEach(b => b.onclick = async () => { const id = b.dataset.id; try { await A('/schools/' + id, { method: 'PATCH', body: JSON.stringify({ consent: { by: $(`.cdby[data-id="${id}"]`).value, note: $(`.cdnote[data-id="${id}"]`).value } }) }); window.loadCareer(); } catch (e) { alert(e.message); } });
    $$('.cdtoggle').forEach(b => b.onclick = async () => { try { await A('/schools/' + b.dataset.id, { method: 'PATCH', body: JSON.stringify({ isOpen: b.dataset.open === '1' }) }); window.loadCareer(); } catch (e) { alert(e.message); } });
    $$('.cddelsch').forEach(b => b.onclick = async () => { const withKids = confirm('Delete "' + b.dataset.name + '".\n\nOK = also delete every student who joined through its link.\nCancel = keep the students (they just lose the school link).'); try { if (await permDelete('/master/career-schools/' + b.dataset.id + (withKids ? '?students=1' : ''), 'Permanently delete the school "' + b.dataset.name + '"' + (withKids ? ' and all its students' : '') + '?')) window.loadCareer(); } catch (e) { alert(e.message); } });
  }

  async function loadSchoolPay(d) {
    const id = d.dataset.id, box = d.querySelector('.cdpayb'), P = window.NSPay;
    try {
      const r = await A('/transactions?schoolId=' + id), tx = r.transactions.filter(x => x.kind === 'school');
      box.className = 'cdpayb';
      box.innerHTML = (tx.length ? `<div class="scroll" style="max-height:none"><table><thead><tr><th>Date</th><th>Amount</th><th>Mode</th><th>JV no.</th><th>Invoice no.</th><th>File</th></tr></thead><tbody>${tx.map(t => `<tr><td>${esc(t.date)}</td><td>Rs ${P.fmtR(t.amount)}</td><td>${esc(t.mode)}${t.reference ? '<div class="muted">' + esc(t.reference) + '</div>' : ''}</td><td>${esc(t.jvNo)}</td><td>${esc(t.invoiceNo)}</td><td>${t.hasFile ? `<a href="#" class="spF" data-id="${t.id}">Open</a>` : ''}</td></tr>`).join('')}</tbody></table></div><p class="muted">Total received: Rs ${P.fmtR(tx.reduce((a, x) => a + x.amount, 0))}</p>` : '<p class="muted">No school payment recorded yet.</p>') + '<b>Record a school payment</b>' + P.payForm('sp' + id, '') + `<div class="row" style="margin-top:8px"><button class="btn spGo" style="margin:0">Save payment</button><span class="spM err"></span></div>`;
      box.querySelectorAll('.spF').forEach(a => a.onclick = e => { e.preventDefault(); P.openTxnFile(a.dataset.id); });
      box.querySelector('.spGo').onclick = async () => { try { const p = await P.readPay(box, 'sp' + id); await A('/transactions', J({ schoolId: id, ...p })); loadSchoolPay(d); } catch (e) { box.querySelector('.spM').textContent = e.message; } };
    } catch (e) { box.textContent = e.message; }
  }

  /* ---------- review & approve ---------- */
  async function vReview() {
    if (!st.schools.length) return needSchool();
    const f = st.f, q = new URLSearchParams({ schoolId: st.schoolId }); if (f.cls) q.set('cls', f.cls); if (f.status) q.set('status', f.status); if (f.flagged) q.set('flagged', '1');
    const data = await A('/submissions?' + q), PS = 100, pages = Math.max(1, Math.ceil(data.submissions.length / PS)); st.page = Math.min(st.page, pages - 1);
    const rows = data.submissions.slice(st.page * PS, st.page * PS + PS), sch = st.schools.find(s => String(s.id) === st.schoolId), again = () => { vReview(); };
    $('#cdBody').innerHTML = `
    <div class="card"><div class="row">${picker()}
      <div><label>Class</label><select id="cdfc"><option value="">All</option>${E.CLASSES.map(c => `<option${f.cls === c ? ' selected' : ''}>${c}</option>`).join('')}</select></div>
      <div><label>Status</label><select id="cdfs"><option value="">All</option>${['pending', 'approved', 'held'].map(c => `<option${f.status === c ? ' selected' : ''}>${c}</option>`).join('')}</select></div>
      <label style="display:flex;gap:6px;align-items:center;margin:0 0 6px"><input type="checkbox" id="cdff"${f.flagged ? ' checked' : ''}> Flagged only</label></div>
      <p class="muted" style="margin:8px 0 0">Students see a result only after you approve it. "Flagged" means answered very fast or with near-identical answers: look at these before releasing. Approve-all-clean skips them.</p>
      <div class="row" style="margin-top:6px"><button class="btn" id="cdapclean">Approve all clean pending (${esc(sch ? sch.name : '')})</button><button class="btn secondary" id="cdapsel">Approve selected (${st.sel.size})</button><button class="btn secondary" id="cdhold">Hold selected</button>
        <button class="btn secondary" id="cdcodes">Result codes CSV</button><button class="btn secondary" id="cdfup">Follow-up list CSV</button></div></div>
    <div class="card"><div class="muted">${data.total} students · page ${st.page + 1} of ${pages}
      <button class="btn secondary" id="cdpp" style="margin:0 4px"${st.page ? '' : ' disabled'}>Prev</button><button class="btn secondary" id="cdpn" style="margin:0"${st.page < pages - 1 ? '' : ' disabled'}>Next</button></div>
      <div class="scroll"><table><thead><tr><th><input type="checkbox" id="cdall"></th><th>Class</th><th>Roll</th><th>Student name</th><th>Result code</th><th>Top career areas</th><th>Flags</th><th>Time</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><input type="checkbox" class="cdsel" value="${r.id}"${st.sel.has(r.id) ? ' checked' : ''}></td><td>${r.cls}-${esc(r.section)}</td><td>${esc(r.roll)}</td><td><b>${esc(r.name)}</b></td><td><code>${esc(r.resultCode)}</code></td>
        <td>${r.topAreas.map(a => esc(a.name)).join(', ')}</td><td>${r.flags.map(x => `<span class="tag">${esc(x)}</span>`).join(' ')}</td>
        <td>${r.durationSec == null ? '' : Math.round(r.durationSec / 60) + ' min'}</td><td><span class="tag ${r.status}">${r.status}</span></td>
        <td><button class="btn secondary cdview" data-ref="sub:${r.id}" style="margin:0;padding:.25rem .6rem">View report</button> ${isAdmin() ? `<button class="btn danger cddel" data-id="${r.id}" style="margin:0;padding:.25rem .6rem">Delete</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="10" class="muted">No students match.</td></tr>'}
      </tbody></table></div></div>`;
    $('#cdsp').onchange = e => { st.schoolId = e.target.value; st.page = 0; st.sel.clear(); again(); };
    $('#cdfc').onchange = e => { f.cls = e.target.value; st.page = 0; again(); }; $('#cdfs').onchange = e => { f.status = e.target.value; st.page = 0; again(); }; $('#cdff').onchange = e => { f.flagged = e.target.checked ? '1' : ''; st.page = 0; again(); };
    $('#cdpp').onclick = () => { st.page--; again(); }; $('#cdpn').onclick = () => { st.page++; again(); };
    $('#cdall').onchange = e => { rows.forEach(r => e.target.checked ? st.sel.add(r.id) : st.sel.delete(r.id)); again(); };
    $$('.cdsel').forEach(c => c.onchange = () => { c.checked ? st.sel.add(c.value) : st.sel.delete(c.value); $('#cdapsel').textContent = 'Approve selected (' + st.sel.size + ')'; });
    const run = async fn => { try { await fn(); } catch (e) { alert(e.message); } };
    $('#cdapclean').onclick = () => run(async () => { if (!confirm('Approve every pending student with no quality flag in this school? They will be able to see their result.')) return; const r = await A('/approve', J({ schoolId: Number(st.schoolId), clean: true })); alert(r.updated + ' results released.'); again(); });
    $('#cdapsel').onclick = () => run(async () => { if (!st.sel.size) return; const r = await A('/approve', J({ ids: [...st.sel] })); st.sel.clear(); alert(r.updated + ' results released.'); again(); });
    $('#cdhold').onclick = () => run(async () => { if (!st.sel.size) return; await A('/hold', J({ ids: [...st.sel] })); st.sel.clear(); again(); });
    $('#cdcodes').onclick = () => dl('/codes.csv?schoolId=' + st.schoolId, 'result-codes.csv'); $('#cdfup').onclick = () => dl('/followup.csv?schoolId=' + st.schoolId, 'followup.csv');
    $$('.cdview').forEach(b => b.onclick = () => window.open('/career.html?review=' + b.dataset.ref, '_blank'));
    $$('.cddash').forEach(b => b.onclick = () => showDetailed(Number(b.dataset.id)));
    $$('.cddel').forEach(b => b.onclick = () => run(async () => { if (!confirm("Permanently delete this student's record?")) return; await A('/submissions/' + b.dataset.id, { method: 'DELETE' }); again(); }));
  }

  /* ---------- school report (anonymous aggregate) ---------- */
  function reportHtml(r, org) {
    const T = E.THEMES, K = r.minGroup, na = `<span class="muted">fewer than ${K}</span>`, active = r.classes.filter(c => c.n);
    const meters = (o, labels) => o ? Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="meter"><span>${esc(labels(k))}</span>${bar(v, 1)}<b>${v}%</b></div>`).join('') : na;
    const share = list => list ? list.map(x => `<div class="meter"><span>${esc(x.label || x.name)}</span>${bar(x.pct)}<b>${x.pct}%</b></div>`).join('') : na;
    return `<div style="border-bottom:3px solid var(--gold);padding-bottom:8px;display:flex;gap:14px;align-items:center;justify-content:space-between"><div><h2 style="margin:0">${esc(r.school.name)}</h2>
      <div class="muted">Learning Curve activity report${r.school.city ? ' · ' + esc(r.school.city) : ''} · ${new Date(r.generatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}<br>Prepared by ${esc(org)}</div></div><img src="/api/settings/logo" style="max-height:64px" onerror="this.style.display='none'" alt=""></div>
    <h3>Key findings</h3><ul>${r.insights.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    <h3>Participation</h3><table><thead><tr><th>Class</th><th>Students</th><th>Headcount</th><th>Participation</th></tr></thead><tbody>${r.classes.map(c => `<tr><td>${c.cls}</td><td>${c.n}</td><td>${c.headcount || '–'}</td><td>${c.participation == null ? '–' : c.participation + '%'}</td></tr>`).join('')}<tr><th>Total</th><th>${r.totals.included}</th><th></th><th></th></tr></tbody></table>
    <h3>Interest profile (average score, all students)</h3>${meters(r.interests.overall, k => T[k].name + ' (' + T[k].full + ')')}
    ${active.length ? `<h3>Interest profile by class</h3><table><thead><tr><th>Class</th>${Object.keys(T).map(k => `<th>${T[k].name}</th>`).join('')}</tr></thead><tbody>${active.map(c => { const o = r.interests.byClass[c.cls]; return `<tr><td>${c.cls}</td>${Object.keys(T).map(k => `<td>${o ? o[k] + '%' : '–'}</td>`).join('')}</tr>`; }).join('')}</tbody></table>` : ''}
    <h3>Career areas most often in students' top three</h3>${share(r.areas.overall)}
    ${active.map(c => `<p class="muted" style="margin:6px 0 2px"><b>Class ${c.cls}:</b> ${r.areas.byClass[c.cls] ? r.areas.byClass[c.cls].map(a => esc(a.name) + ' ' + a.pct + '%').join(' · ') : na}</p>`).join('')}
    ${r.leaning.classes810 ? `<h3>Stream leaning, Classes VIII–X</h3>${share(r.leaning.classes810)}<p class="muted">A leaning to discuss with families, not a recommendation or a decision.</p>` : ''}
    ${r.subjects.classes1112 ? `<h3>Current subject combinations, Classes XI–XII</h3>${share(r.subjects.classes1112)}` : ''}
    <h3>Learning preferences</h3>${share(r.learning.overall)}
    <h3>What matters at work (average importance)</h3>${meters(r.motivators.overall, k => E.MOTIV_TXT[k][0])}
    <h3>Self-rated strengths (average comfort, not measured ability)</h3>${meters(r.strengths.overall, k => E.STRENGTH.find(s => s[0] === k)[1])}
    <div class="note" style="margin-top:14px">This is an indicative, self-reported snapshot to guide career conversations and activities. It is not a diagnostic or selection tool. For a measured, in-depth assessment and individual counselling, contact ${esc(org)} · www.navasetu.online · navasetuinitiatives@gmail.com</div>`;
  }

  /* ---------- school dashboard: how a school's students are progressing ---------- */
  async function vDash() {
    if (!st.schools.length) return needSchool();
    const d = await A('/school-dashboard/' + st.schoolId), F = d.funnel, SL = d.stageLabels;
    const pct = (a, b) => (b ? Math.min(100, Math.round(100 * a / b)) : 0), bar = (v, g) => `<div class="cdbar${g ? ' g' : ''}"><i style="width:${v}%"></i></div>`;
    const base = d.expected || F.registered, flt = st.dashStage || '', fc = st.dashClass || '';
    const list = d.students.filter(x => (!flt || x.stage === flt) && (!fc || String(x.cls).split(/[-\s]/)[0] === fc));
    const tile = (n, l, sub) => `<div style="flex:1;min-width:130px;background:#F6F7FD;border:1px solid #E3E6F6;border-radius:12px;padding:.7rem .9rem"><div style="font-size:1.6rem;font-weight:700;color:#1E2A78">${n}</div><div style="font-weight:600">${l}</div>${sub ? `<div class="muted" style="font-size:.78rem">${sub}</div>` : ''}</div>`;
    const steps = [['Registered', F.registered, base], ['Answered Part A', F.partA, base], ['Detailed questionnaire sent', F.submitted, base], ['Report released', F.report, base], ['15-minute session booked or done', F.session, base], ['Session done', F.sessionDone, base]];
    $('#cdBody').innerHTML = `<div class="card"><div class="row">${picker()}<button class="btn" id="cdDp" style="margin:0">Progress report for the school (PDF)</button><button class="btn secondary" id="cdDc" style="margin:0">Student list (CSV, internal)</button></div>
      <p class="muted" style="margin:8px 0 0">${esc(d.school.name)}${d.school.city ? ', ' + esc(d.school.city) : ''} · code ${esc(d.school.code)} · ${d.school.isOpen ? 'open' : 'closed'}. The school report is anonymous: counts only, no names.</p></div>
    <div class="card"><div style="display:flex;gap:.7rem;flex-wrap:wrap">${tile(F.registered + (d.expected ? ' / ' + d.expected : ''), 'Registered', d.expected ? pct(F.registered, d.expected) + '% of expected students' : 'No student counts entered')}${tile(F.partA, 'Answered Part A', pct(F.partA, base) + '%')}${tile(F.report, 'Reports released', pct(F.report, base) + '%')}${tile(F.sessionDone, 'Sessions done', pct(F.sessionDone, base) + '%')}${tile(F.upgraded, 'Upgraded to a bigger plan', '')}</div></div>
    <div class="card"><h3 style="margin-top:0">Progress, step by step</h3>${steps.map(([l, n, b]) => `<div class="meter" style="grid-template-columns:240px 1fr 90px"><span>${l}</span>${bar(pct(n, b))}<b>${n}${b ? ' · ' + pct(n, b) + '%' : ''}</b></div>`).join('')}</div>
    <div class="card"><h3 style="margin-top:0">Class by class</h3><div class="scroll" style="max-height:none"><table><thead><tr><th>Class</th><th>Expected</th><th>Registered</th><th>Part A</th><th>Report released</th><th>Session done</th><th style="min-width:140px">Participation</th></tr></thead><tbody>${d.classes.filter(c => c.headcount || c.registered).map(c => `<tr><td><b>${c.cls}</b></td><td>${c.headcount || '-'}</td><td>${c.registered}</td><td>${c.partA}</td><td>${c.report}</td><td>${c.sessionDone}</td><td>${c.headcount ? bar(pct(c.registered, c.headcount), 1) : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No students yet.</td></tr>'}</tbody></table></div></div>
    <div class="card"><h3 style="margin-top:0">Career areas most often in students' top three</h3>${d.areas.length ? d.areas.map(a => `<div class="meter"><span>${esc(a.name)}</span>${bar(a.pct)}<b>${a.pct}%</b></div>`).join('') + `<p class="muted" style="margin:6px 0 0">Based on ${d.areaBase} students who answered Part A.</p>` : '<p class="muted" style="margin:0">Shown once at least 5 students have answered, so that no child can be picked out.</p>'}</div>
    <div class="card"><div class="row"><h3 style="margin:0">Students</h3><select id="cdDcl" class="cdw"><option value="">All classes</option>${d.classes.map(c => `<option${fc === c.cls ? ' selected' : ''}>${c.cls}</option>`).join('')}</select><select id="cdDst" class="cdw"><option value="">All stages</option>${Object.entries(SL).map(([k, v]) => `<option value="${k}"${flt === k ? ' selected' : ''}>${v}</option>`).join('')}</select><span class="muted">${list.length} shown</span></div>
      <div class="scroll" style="margin-top:8px"><table><thead><tr><th>Student ID</th><th>Name</th><th>Class</th><th>Stage</th></tr></thead><tbody>${list.map(x => `<tr><td>${esc(x.code)}</td><td>${esc(x.name)}</td><td>${esc(x.cls)}</td><td><span class="tag ${x.stage === 'registered' || x.stage === 'answering' ? 'pending' : 'approved'}">${esc(SL[x.stage])}</span></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No students match.</td></tr>'}</tbody></table></div></div>`;
    $('#cdsp').onchange = e => { st.schoolId = e.target.value; vDash(); };
    $('#cdDcl').onchange = e => { st.dashClass = e.target.value; vDash(); }; $('#cdDst').onchange = e => { st.dashStage = e.target.value; vDash(); };
    $('#cdDc').onclick = () => { const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; const txt = '﻿' + [['Student ID', 'Name', 'Class', 'Stage'], ...d.students.map(x => [x.code, x.name, x.cls, SL[x.stage]])].map(r => r.map(q).join(',')).join('\r\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv' })); a.download = d.school.code + '-students.csv'; document.body.appendChild(a); a.click(); a.remove(); };
    $('#cdDp').onclick = async () => { let org = 'NavaSetu Initiatives'; try { org = (await (await fetch('/api/settings')).json()).org_name || org; } catch (e) { /* default */ }
      const w = window.open('', '_blank'); if (!w) return alert('Please allow pop-ups to print the report.');
      const rowsH = d.classes.filter(c => c.headcount || c.registered).map(c => `<tr><td>Class ${c.cls}</td><td>${c.headcount || '-'}</td><td>${c.registered}</td><td>${c.partA}</td><td>${c.report}</td><td>${c.sessionDone}</td></tr>`).join('');
      w.document.write(`<html><head><title>${esc(d.school.name)} - Learning Curve progress report</title><style>body{font-family:-apple-system,Segoe UI,Inter,sans-serif;color:#1F2937;margin:28px;font-size:12px}h1{color:#1E2A78;margin:0}h2{color:#1E2A78;font-size:14px;margin:18px 0 6px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:5px 7px;border-bottom:1px solid #E5E7EB}.m{display:grid;grid-template-columns:230px 1fr 90px;gap:8px;align-items:center;margin:4px 0}.b{height:9px;background:#ece7d3;border-radius:9px;overflow:hidden}.b i{display:block;height:100%;background:#1E2A78}.k{display:flex;gap:10px;margin:10px 0}.k div{flex:1;background:#F6F7FD;border:1px solid #E3E6F6;border-radius:10px;padding:8px 10px}.k b{font-size:20px;color:#1E2A78;display:block}.n{background:#f1f3fb;border:1px solid #dde1f3;border-radius:8px;padding:8px 10px;margin-top:16px}</style></head><body>
        <h1>Learning Curve by NavaSetu: progress report</h1><div>${esc(d.school.name)}${d.school.city ? ', ' + esc(d.school.city) : ''} · prepared ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
        <div class="k"><div><b>${F.registered}${d.expected ? ' / ' + d.expected : ''}</b>students registered</div><div><b>${F.partA}</b>answered Part A</div><div><b>${F.report}</b>reports released</div><div><b>${F.sessionDone}</b>counselling sessions done</div></div>
        <h2>Progress</h2>${steps.map(([l, n, b]) => `<div class="m"><span>${l}</span><div class="b"><i style="width:${pct(n, b)}%"></i></div><b>${n}${b ? ' · ' + pct(n, b) + '%' : ''}</b></div>`).join('')}
        <h2>Class by class</h2><table><thead><tr><th>Class</th><th>Expected</th><th>Registered</th><th>Part A</th><th>Report released</th><th>Session done</th></tr></thead><tbody>${rowsH}</tbody></table>
        ${d.areas.length ? `<h2>Career areas most often in students' top three</h2>${d.areas.map(a => `<div class="m"><span>${esc(a.name)}</span><div class="b"><i style="width:${a.pct}%"></i></div><b>${a.pct}%</b></div>`).join('')}<div style="color:#6B7280">Based on ${d.areaBase} students. Self-reported interests, shared as a conversation starter and not a prediction.</div>` : ''}
        <div class="n">No student names or individual results are shared in this report. For questions: ${esc(org)} · www.navasetu.online · navasetuinitiatives@gmail.com · WhatsApp 8448835109</div></body></html>`);
      w.document.close(); setTimeout(() => w.print(), 400); };
  }
  async function vReport() {
    if (!st.schools.length) return needSchool();
    const r = (await A('/report/' + st.schoolId)).report; let org = 'NavaSetu Initiatives'; try { org = (await (await fetch('/api/settings')).json()).org_name || org; } catch (e) { /* default */ }
    $('#cdBody').innerHTML = `<div class="card"><div class="row">${picker()}<button class="btn" id="cdpr" style="margin:0">Print / Save as PDF</button><button class="btn secondary" id="cdxl" style="margin:0">Download Excel</button></div>
      <p class="muted" style="margin:8px 0 0">The report is anonymous: no names or roll numbers, and any class with fewer than ${r.minGroup} students is not broken out. It counts pending and approved students, not held ones.</p></div>
      <div class="card rep" id="cdRep">${reportHtml(r, org)}</div>`;
    $('#cdsp').onchange = e => { st.schoolId = e.target.value; vReport(); };
    $('#cdxl').onclick = () => dl('/report/' + st.schoolId + '/xlsx', 'career-discovery-report.xlsx');
    $('#cdpr').onclick = () => { const w = window.open('', '_blank'); w.document.write(`<html><head><title>${esc(r.school.name)} - Learning Curve report</title><style>body{font-family:-apple-system,Segoe UI,Inter,sans-serif;color:#1F2937;margin:24px;font-size:12px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:4px 6px;border-bottom:1px solid #E5E7EB}.meter{display:grid;grid-template-columns:200px 1fr 44px;gap:8px;align-items:center;margin:4px 0}.cdbar{height:9px;background:#ece7d3;border-radius:9px;overflow:hidden}.cdbar i{display:block;height:100%;background:#0a0e27}.cdbar.g i{background:#D4A017}.muted{color:#6B7280}.note{background:#f1f3fb;border:1px solid #dde1f3;border-radius:8px;padding:8px 10px}h3{margin:14px 0 6px;page-break-after:avoid}table,.meter{page-break-inside:avoid}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${$('#cdRep').innerHTML}<script>window.onload=function(){setTimeout(function(){window.print();},400);};<\/script></body></html>`); w.document.close(); };
  }

  /* ---------- student leads ---------- */
  const LSTAT = ['new', 'contacted', 'interested', 'converted', 'not-interested'], SRC = { demo: 'Public demo', school: 'School activity', manual: 'Added by staff' };
  async function vLeads() {
    const f = st.lf, q = new URLSearchParams(); Object.entries(f).forEach(([k, v]) => v && q.set(k, v));
    const d = await A('/leads?' + q), couns = await loadCounsellors();
    $('#cdBody').innerHTML = `
    <div class="card"><div class="row"><h2 style="margin:0">Student leads</h2><span class="muted">${d.total} shown${isAdmin() ? '' : ' (leads assigned to you)'}</span><button class="btn secondary" id="cdlcsv" style="margin:0 0 0 auto">Download CSV</button><button class="btn" id="cdladd" style="margin:0">Add a lead</button></div>
      <p class="muted" style="margin:6px 0">Parents' contact details left through the free student app. They are kept by NavaSetu only and are never shown to the school.</p>
      <div class="row"><div><label>Search name / mobile / email</label><input id="cdlq" value="${esc(f.q)}" style="width:210px"></div>
        <div><label>Source</label><select id="cdlsrc"><option value="">All</option>${Object.entries(SRC).map(([k, v]) => `<option value="${k}"${f.source === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
        <div><label>Status</label><select id="cdlst"><option value="">All</option>${LSTAT.map(x => `<option${f.status === x ? ' selected' : ''}>${x}</option>`).join('')}</select></div>
        <div><label>School</label><select id="cdlsc"><option value="">All</option>${st.schools.map(s => `<option value="${s.id}"${String(s.id) === f.schoolId ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <button class="btn secondary" id="cdlgo" style="margin:0">Search</button></div></div>
    <div class="card" id="cdaddbox" style="display:none"><h2>Add a lead</h2><div class="row"><div><label>Name</label><input id="cdan" style="width:190px"></div><div><label>Mobile</label><input id="cdam" maxlength="10" style="width:130px"></div><div><label>Email</label><input id="cdae" style="width:210px"></div>
      <div><label>Student name</label><input id="cdas" style="width:160px"></div><div><label>Class</label><input id="cdac" style="width:70px"></div></div><label>Note</label><input id="cdano" style="width:100%"><div class="err" id="cdaerr"></div><button class="btn" id="cdasave">Save lead</button></div>
    <div class="card"><div class="scroll"><table><thead><tr><th>Date</th><th>Student name</th><th>Class</th><th>Parent / contact</th><th>Mobile</th><th>Email / login ID</th><th>Source</th><th>Status</th>${isAdmin() ? '<th>Assigned</th>' : ''}<th>Note</th><th></th></tr></thead><tbody>
    ${d.leads.map(l => `<tr><td>${fmtD(l.createdAt)}</td><td><b>${esc(l.studentName) || '<span class="muted">not given</span>'}</b><div class="muted">${(l.topAreas || []).map(a => esc(a.name || a.area)).join(', ')}${l.schoolName ? ' · ' + esc(l.schoolName) : ''}</div>${l.hasAnswers ? `<button class="btn secondary cdview" data-ref="lead:${l.id}" style="margin:4px 0 0;padding:.2rem .55rem">View report</button>` : ''}${l.detailed ? ` <button class="btn secondary cddash" data-id="${l.detailed.id}" style="margin:4px 0 0;padding:.2rem .55rem">Dashboard &amp; detailed report (${esc(l.detailed.status)})</button>` : ''}</td>
      <td>${esc(l.classLabel)} ${esc(l.stream)}</td><td>${esc(l.contactName)}</td><td>${esc(l.mobile)}</td><td>${esc(l.email)}${l.hasAccount ? `<div class="muted">Login: ${esc(l.loginEmail)}</div><button class="btn secondary cdpw" data-id="${l.id}" style="margin:4px 0 0;padding:.2rem .55rem">Reset password</button>` : ''}</td>
      <td><span class="tag">${SRC[l.source] || l.source}</span></td>
      <td><select class="cdlstat" data-id="${l.id}">${LSTAT.map(x => `<option${l.status === x ? ' selected' : ''}>${x}</option>`).join('')}</select></td>
      ${isAdmin() ? `<td><select class="cdlasg" data-id="${l.id}"><option value="">Unassigned</option>${couns.map(u => `<option value="${u.id}"${l.assignedTo === u.id ? ' selected' : ''}>${esc(u.full_name)}</option>`).join('')}</select></td>` : ''}
      <td><input class="cdlnote" data-id="${l.id}" value="${esc(l.note)}" style="width:150px"></td>
      <td>${isAdmin() ? `<button class="btn danger cdldel" data-id="${l.id}" style="margin:0;padding:.25rem .6rem">Delete</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="11" class="muted">No leads yet.</td></tr>'}</tbody></table></div></div>`;
    const reload = () => { f.q = $('#cdlq').value; f.source = $('#cdlsrc').value; f.status = $('#cdlst').value; f.schoolId = $('#cdlsc').value; vLeads(); };
    $('#cdlgo').onclick = reload; $('#cdlq').onkeydown = e => { if (e.key === 'Enter') reload(); }; ['#cdlsrc', '#cdlst', '#cdlsc'].forEach(s => $(s).onchange = reload);
    $$('.cdview').forEach(b => b.onclick = () => window.open('/career.html?review=' + b.dataset.ref, '_blank'));
    $$('.cdpw').forEach(b => b.onclick = async () => {
      if (!confirm('Set a new temporary password for this student? Their old password will stop working.')) return;
      try { const r = await A('/leads/' + b.dataset.id + '/reset-password', J({})); prompt('Give this to the student (login: ' + r.loginEmail + ' or mobile ' + r.mobile + '). It is shown only once. Copy it now:', r.password); }
      catch (e) { alert(e.message); }
    });
    $('#cdlcsv').onclick = () => dl('/leads.csv?' + q, 'career-leads.csv');
    $('#cdladd').onclick = () => { const b = $('#cdaddbox'); b.style.display = b.style.display === 'none' ? 'block' : 'none'; };
    $('#cdasave').onclick = async () => { try { await A('/leads', J({ contactName: $('#cdan').value, mobile: $('#cdam').value, email: $('#cdae').value, studentName: $('#cdas').value, classLabel: $('#cdac').value, note: $('#cdano').value })); vLeads(); } catch (e) { $('#cdaerr').textContent = e.message; } };
    const patch = (id, body) => A('/leads/' + id, { method: 'PATCH', body: JSON.stringify(body) }).catch(e => alert(e.message));
    $$('.cdlstat').forEach(s => s.onchange = () => patch(s.dataset.id, { status: s.value })); $$('.cdlasg').forEach(s => s.onchange = () => patch(s.dataset.id, { assignedTo: s.value || null })); $$('.cdlnote').forEach(s => s.onchange = () => patch(s.dataset.id, { note: s.value }));
    $$('.cdldel').forEach(b => b.onclick = async () => { if (!confirm('Delete this lead?')) return; await A('/leads/' + b.dataset.id, { method: 'DELETE' }); vLeads(); });
  }
})();
