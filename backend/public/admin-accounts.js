/* Accounts tab (admin only): payments ledger, price list, retention. Billing/invoices live in NS-ERP; this only records receipts. */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = (p, o) => api('/career/admin' + p, o), J = (m, b) => ({ method: m, body: JSON.stringify(b) });
  const fmtR = n => Number(n || 0).toLocaleString('en-IN');
  const day = x => (x ? new Date(String(x).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const S = { sub: 'txn', q: '', kind: '', from: '', to: '' };
  const root = () => document.getElementById('accountsRoot');
  const $ = s => root().querySelector(s), $$ = s => root().querySelectorAll(s);

  function frame(body) {
    root().innerHTML = `<div class="card"><h2 style="margin-top:0">Accounts</h2><p class="muted" style="margin:0 0 .6rem">Record receipts here. Invoices are made in NS-ERP: enter the JV and invoice numbers against each payment.</p>
      <div style="display:flex;gap:.4rem;flex-wrap:wrap">${[['txn', 'Payments'], ['price', 'Price list'], ['ret', 'Retention']].map(([k, l]) => `<button class="btn ${S.sub === k ? '' : 'secondary'} acSub" data-k="${k}" style="margin:0">${l}</button>`).join('')}</div></div><div id="acBody">${body || ''}</div>`;
    $$('.acSub').forEach(b => b.onclick = () => { S.sub = b.dataset.k; load(); });
  }
  async function dlCsv() {
    const r = await fetch('/api/career/admin/transactions.csv', { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) return alert('Download failed');
    const b = await r.blob(), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'transactions.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
  async function vTxn() {
    const q = new URLSearchParams(); if (S.q) q.set('q', S.q); if (S.kind) q.set('kind', S.kind); if (S.from) q.set('from', S.from); if (S.to) q.set('to', S.to);
    const r = await A('/transactions?' + q), tx = r.transactions;
    $('#acBody').innerHTML = `<div class="card"><div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:flex-end">
      <div><label>Search</label><input id="acQ" value="${esc(S.q)}" placeholder="name, Student ID, JV, invoice" style="width:230px"></div>
      <div><label>Type</label><select id="acK" style="width:auto"><option value="">All</option>${[['plan', 'Student plan'], ['upgrade', 'Upgrade'], ['school', 'School'], ['other', 'Other']].map(([k, l]) => `<option value="${k}"${S.kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div><label>From</label><input id="acF" type="date" value="${esc(S.from)}" style="width:auto"></div><div><label>To</label><input id="acT" type="date" value="${esc(S.to)}" style="width:auto"></div>
      <button class="btn" id="acGo" style="margin:0">Filter</button><button class="btn secondary" id="acCsv" style="margin:0">Download CSV</button></div>
      <p style="margin:.7rem 0 .3rem"><b>${tx.length}</b> payments, total <b>Rs ${fmtR(r.total)}</b> (incl. GST)</p>
      <div style="overflow:auto"><table><thead><tr><th>Date</th><th>Amount</th><th>Type</th><th>Student / School</th><th>Mode</th><th>JV no.</th><th>Invoice no.</th><th>File</th><th></th></tr></thead><tbody>${tx.map(t => `<tr><td>${esc(day(t.date))}</td><td>Rs ${fmtR(t.amount)}</td><td>${esc(t.kind)}${t.plan ? '<div class="muted" style="font-size:.75rem">' + esc(t.plan) + '</div>' : ''}</td><td>${esc(t.student || t.school || '')}${t.studentCode ? '<div class="muted" style="font-size:.75rem">' + esc(t.studentCode) + '</div>' : ''}${t.student && t.school ? '<div class="muted" style="font-size:.75rem">' + esc(t.school) + '</div>' : ''}</td><td>${esc(t.mode)}${t.reference ? '<div class="muted" style="font-size:.75rem">' + esc(t.reference) + '</div>' : ''}</td><td>${esc(t.jvNo)}</td><td>${esc(t.invoiceNo)}</td><td>${t.hasFile ? `<a href="#" class="acF" data-id="${t.id}">Open</a>` : ''}</td><td><a href="#" class="acE" data-id="${t.id}">Edit</a> · <a href="#" class="acD" data-id="${t.id}" style="color:#b91c1c">Delete</a></td></tr>`).join('') || '<tr><td colspan="9" class="muted">No payments found.</td></tr>'}</tbody></table></div></div>`;
    const go = () => { S.q = $('#acQ').value; S.kind = $('#acK').value; S.from = $('#acF').value; S.to = $('#acT').value; vTxn(); };
    $('#acGo').onclick = go; $('#acQ').onkeydown = e => { if (e.key === 'Enter') go(); }; $('#acCsv').onclick = dlCsv;
    $$('.acF').forEach(a => a.onclick = e => { e.preventDefault(); window.openTxnFile(a.dataset.id); });
    $$('.acE').forEach(a => a.onclick = async e => { e.preventDefault(); const t = tx.find(x => String(x.id) === a.dataset.id);
      const jv = prompt('JV number', t.jvNo || ''); if (jv === null) return; const inv = prompt('Invoice number', t.invoiceNo || ''); if (inv === null) return;
      try { await A('/transactions/' + t.id, J('PATCH', { jvNo: jv, invoiceNo: inv })); vTxn(); } catch (x) { alert(x.message); } });
    $$('.acD').forEach(a => a.onclick = async e => { e.preventDefault(); try { if (await permDelete('/career/admin/transactions/' + a.dataset.id, 'Delete this payment record?')) vTxn(); } catch (x) { alert(x.message); } });
  }
  async function vPrice() {
    const r = await A('/prices'), items = r.items || [];
    const APPLIES = ['Classes VIII-X', 'Classes XI-XII', 'All classes', 'Schools', 'Parents', 'Other'];
    const optA = v => APPLIES.map(x => `<option${x === v ? ' selected' : ''}>${x}</option>`).join('') + (v && !APPLIES.includes(v) ? `<option selected>${esc(v)}</option>` : '');
    $('#acBody').innerHTML = `<div class="card"><h3 style="margin-top:0">Plan prices (incl. 18% GST)</h3><p class="muted">These plans run the student dashboards, so they can be re-priced but not removed. A new price only affects new quotes and upgrade amounts; payments already recorded stay as they are.</p>
      <div style="overflow:auto"><table><thead><tr><th>Plan</th><th>Classes</th><th>Price (Rs)</th><th>Original</th></tr></thead><tbody>${r.prices.map(p => `<tr><td>${esc(p.product)} · ${esc(p.level)}</td><td>${esc(p.classes)}</td><td><input type="number" min="0" class="acP" data-k="${esc(p.key)}" value="${p.price}" style="width:110px"></td><td class="muted">${fmtR(p.default)}</td></tr>`).join('')}</tbody></table></div>
      <button class="btn" id="acPs">Save plan prices</button> <span id="acPm" style="font-size:.85rem"></span></div>
    <div class="card"><h3 style="margin-top:0">Other prices</h3><p class="muted">Keep any other price you quote here: a single session, a parent session, a school workshop, a package for a school. Add, change or delete as needed.</p>
      <div style="overflow:auto"><table><thead><tr><th>Name</th><th>Applies to</th><th>Price (Rs)</th><th>Note</th><th></th></tr></thead><tbody>${items.map(i => `<tr data-id="${i.id}"><td><input class="piN" value="${esc(i.name)}" maxlength="100" style="min-width:200px"></td><td><select class="piA">${optA(i.applies)}</select></td><td><input type="number" min="0" class="piP" value="${i.price}" style="width:110px"></td><td><input class="piT" value="${esc(i.note)}" maxlength="200" style="min-width:160px"></td><td style="white-space:nowrap"><button class="btn secondary piS" style="margin:0">Save</button> <button class="btn secondary danger piD" style="margin:0">Delete</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nothing added yet.</td></tr>'}</tbody></table></div>
      <h4 style="margin:1rem 0 .3rem">Add a price</h4><div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:flex-end"><div><label>Name</label><input id="niN" maxlength="100" placeholder="e.g. Single 60-minute session" style="min-width:240px"></div><div><label>Applies to</label><select id="niA">${optA('')}</select></div><div><label>Price (Rs)</label><input id="niP" type="number" min="0" style="width:110px"></div><div><label>Note</label><input id="niT" maxlength="200" style="min-width:180px"></div><button class="btn" id="niGo" style="margin:0">Add</button></div><div id="niM" style="font-size:.85rem;margin-top:.4rem"></div></div>`;
    $('#acPs').onclick = async () => { const prices = {}; $$('.acP').forEach(i => { prices[i.dataset.k] = Number(i.value); });
      try { await A('/prices', J('PUT', { prices })); $('#acPm').style.color = '#1f7a55'; $('#acPm').textContent = 'Saved.'; } catch (e) { $('#acPm').style.color = '#b91c1c'; $('#acPm').textContent = e.message; } };
    const say = (t, ok) => { const m = $('#niM'); m.style.color = ok ? '#1f7a55' : '#b91c1c'; m.textContent = t; };
    $('#niGo').onclick = async () => { try { await A('/price-items', J('POST', { name: $('#niN').value, applies: $('#niA').value, price: $('#niP').value, note: $('#niT').value })); vPrice(); } catch (e) { say(e.message); } };
    $$('.piS').forEach(b => b.onclick = async () => { const tr = b.closest('tr'); try { await A('/price-items/' + tr.dataset.id, J('PATCH', { name: tr.querySelector('.piN').value, applies: tr.querySelector('.piA').value, price: tr.querySelector('.piP').value, note: tr.querySelector('.piT').value })); say('Saved.', true); } catch (e) { say(e.message); } });
    $$('.piD').forEach(b => b.onclick = async () => { const tr = b.closest('tr'); try { if (await permDelete('/career/admin/price-items/' + tr.dataset.id, 'Delete "' + tr.querySelector('.piN').value + '" from the price list?')) vPrice(); } catch (e) { say(e.message); } });
  }
  async function vRet() {
    const r = await A('/retention'), row = x => `<tr><td>${esc(x.code || '')}</td><td>${esc(x.name)}</td><td>${esc(x.school || x.cls)}</td><td>${esc(day(x.lastOpen))}</td><td>${esc(day(x.revokeOn))}</td><td>${x.hold ? 'Protected' : ''}</td></tr>`;
    const tbl = (t, L) => `<div class="card"><h3 style="margin-top:0">${t} (${L.length})</h3>${L.length ? `<div style="overflow:auto"><table><thead><tr><th>Student ID</th><th>Name</th><th>School / Class</th><th>Open until</th><th>Records deleted on</th><th></th></tr></thead><tbody>${L.map(row).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0">None.</p>'}</div>`;
    $('#acBody').innerHTML = `<div class="card"><h3 style="margin-top:0">How retention works</h3><p class="muted" style="margin:0">A paid dashboard closes the day after the plan period ends; school students stay open until 31 July after Class XII. After closing, records are kept for 2 months and then the student's answers and dashboard are deleted automatically. Contact details, Student ID and payment records are always kept. Accounts unused for the dormancy period are archived and wake up when the student logs in.</p>
      <div style="display:flex;gap:.6rem;flex-wrap:wrap;align-items:flex-end;margin-top:.7rem"><div><label>Dormant after (months)</label><input id="rtM" type="number" min="3" max="240" value="${r.dormantMonths}" style="width:110px"></div><button class="btn secondary" id="rtS" style="margin:0">Save</button><button class="btn danger" id="rtRun" style="margin:0">Run clean-up now</button><span class="muted">${(r.dueNow || []).length} due for deletion · ${(r.dormantDue || []).length} due to go dormant · ${r.counts.dormant} dormant · ${r.counts.purged} cleaned</span></div><div id="rtMsg" style="font-size:.85rem;margin-top:.4rem"></div></div>
      ${tbl('Closing within 30 days', r.soon)}${tbl('On hold (dashboard locked)', r.hold)}
      <div class="card"><h3 style="margin-top:0">Recent clean-up log</h3>${r.log.length ? r.log.map(l => `<div class="muted">${esc(day(l.at))} · ${esc(l.student_code || l.lead_id)} · ${esc(l.kind)}</div>`).join('') : '<p class="muted" style="margin:0">Nothing yet.</p>'}</div>`;
    $('#rtS').onclick = async () => { try { await A('/retention/settings', J('PUT', { dormantMonths: $('#rtM').value })); $('#rtMsg').style.color = '#1f7a55'; $('#rtMsg').textContent = 'Saved.'; } catch (e) { $('#rtMsg').style.color = '#b91c1c'; $('#rtMsg').textContent = e.message; } };
    $('#rtRun').onclick = async () => { const pw = prompt('This permanently deletes the answers and dashboards of every student past the hold period.\n\nEnter the delete password to run it now:'); if (!pw) return;
      try { const o = await api('/career/admin/retention/run', { method: 'POST', body: '{}', headers: { 'x-delete-password': pw } }); alert('Done. Deleted: ' + (o.purged || []).length + ', made dormant: ' + (o.archived || []).length); vRet(); } catch (e) { alert(e.message); } };
  }
  async function load() {
    frame('<div class="card muted">Loading...</div>');
    try { await ({ txn: vTxn, price: vPrice, ret: vRet }[S.sub])(); } catch (e) { $('#acBody').innerHTML = '<div class="card err">' + esc(e.message) + '</div>'; }
  }
  window.loadAccounts = load;
})();
