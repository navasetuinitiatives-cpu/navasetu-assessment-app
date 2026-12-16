/* Entrance routes (after school / after graduation) and ranked colleges, per career.
   Only entries checked against official sites are listed. LAST = date of that check. Dates change every year: re-check before use.
   Colleges follow the NIRF India Rankings 2025 order (nirfindia.org). NIRF gives no "popularity" score, so none is shown. */
(function (g) {
  const LAST = '16 Dec 2026', LIB = 'https://navasetu.edumilestones.com/global-career-library/';
  const UPSC = 'https://www.upsc.gov.in/active-examinations/', A = 'ANY', PCM = ['PCM', 'PCMB'];
  const NDA = { id: 'upsc', n: 'NDA and NA (I) 2027', el: A, w: 'Exam 11 Apr 2027 · apply by 22 Dec 2026', t: 'Conducted by UPSC (Notice 03/2027). The Army wing takes any stream. Navy and Air Force wings need Physics, Chemistry and Maths. Open to men and women.', u: UPSC + 'national-defence-academy-and-naval-academy-examination-i-2027/' };
  const NAVY = { id: 'navy', n: 'Indian Navy 10+2 B.Tech cadet entry', el: PCM, w: 'Apply 18 Dec 2026 to 11 Jan 2027 · course starts Jul 2027', t: 'Needs 70% in PCM and 50% in English. Shortlisting is by JEE Main rank, then SSB and medical. Four-year B.Tech at the Indian Naval Academy, Ezhimala.', u: 'https://www.joinindiannavy.gov.in/' };
  const CDS = { id: 'upsc', n: 'Combined Defence Services (I) 2027', el: A, w: 'Exam 11 Apr 2027 · apply by 22 Dec 2026', t: 'Conducted by UPSC (Notice 04/2027), for graduates. Leads to IMA, INA, AFA and OTA.', u: UPSC + 'combined-defence-services-examination-i-2027/' };
  const CSE = { id: 'upsc', n: 'UPSC Civil Services Examination', el: A, w: 'Prelims 23 May 2027', t: 'Conducted by UPSC, for graduates. The route to IAS, IPS and other central services.', u: UPSC + 'civil-services-preliminary-examination-2027/' };
  const CUET = { id: 'cuet', n: 'CUET (UG)', el: A, w: 'Held in May to June · 2027 dates not announced yet', t: 'Used for admission to central universities and many other universities. Choose papers that match the course you want.', u: 'https://cuet.nta.nic.in/' };
  // path id -> routes. replace:true means the older guide list is not used for that group.
  const PATH = {
    defence: { after: [NDA, NAVY], grad: [CDS], replace: { after: true } },
    police: { grad: [CSE], replace: { after: true } },
    civils: { grad: [CSE] },
    lang: { after: [CUET], replace: { after: true } }
  };
  const ok = (x, stream) => x.el === A || !stream || x.el.includes(stream);
  const old = (pid, stream) => window.NSEXAMS ? (stream ? NSEXAMS.forStream(stream, pid) : NSEXAMS.forCareer(pid)) : [];
  // newer, checked details that replace the June 2026 guide text for one exam (source: official site, NavaSetu NMIMS 2027 sheet)
  const OVR = {
    npat: { n: 'NMIMS NPAT 2027', w: 'Phase 1: apply 30 Nov 2026 to 15 Feb 2027, exam 6 to 22 Mar 2027 · Phase 2: apply 16 Feb to 30 Mar 2027, exam 9 Apr to 17 May 2027', t: 'For BBA (including Management and Marketing, and Branding and Advertising), B.Com, B.Sc Economics and more at NMIMS campuses. Minimum 50% in Class XII. Maths is needed only for some programmes (such as BBA Finance and B.Sc Finance); BBA Management and Marketing needs none. One main attempt plus two retakes, best score counts. 120 questions, 120 minutes, no negative marking.' }
  };
  const norm = x => Object.assign({ id: x.id, n: x.n, w: x.w, t: x.t, u: x.u }, OVR[x.id] || {});
  // exams for one career path; stream is '' when not yet chosen
  function forPath(pid, stream) {
    const p = PATH[pid] || {}, rep = p.replace || {};
    const after = (rep.after ? [] : old(pid, stream).filter(x => x.id !== 'nda' && x.id !== 'tes')).map(norm).concat((p.after || []).filter(x => ok(x, stream)).map(norm));
    const grad = (p.grad || []).filter(x => ok(x, stream)).map(norm);
    return { after, grad };
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const row = x => `<div data-ex="${esc(x.id || '')}" style="padding:9px 0;border-bottom:1px solid var(--line)"><b>${esc(x.n)}</b><span class="nswatch"></span><div style="font-size:.84rem">${esc(x.w)}</div><div class="mute" style="font-size:.82rem">${esc(x.t)} <a href="${esc(x.u)}" target="_blank" rel="noopener">Official website</a></div></div>`;
  const sub = t => `<div style="font-weight:600;color:var(--navy);font-size:.9rem;margin:12px 0 0">${t}</div>`;
  // Student: one block per career, after school and after graduation
  function studentBlock(paths, stream, noteHtml) {
    const parts = paths.map((p, i) => {
      const e = forPath(p.id, stream); if (!e.after.length && !e.grad.length) return `<div style="padding:10px 0;margin-top:${i ? 16 : 10}px;border-bottom:1px solid var(--line)"><b>${esc(p.name || p.id)}</b><div class="mute" style="font-size:.84rem">We have not yet verified the entrance route for this career. Your counsellor will confirm it with you. See the <a href="${LIB}" target="_blank" rel="noopener">Career library</a>.</div></div>`;
      return `<div style="display:flex;gap:10px;align-items:center;padding-bottom:6px;border-bottom:1px solid var(--line);margin-top:${i ? 16 : 10}px"><div style="width:28px;height:28px;border-radius:50%;background:var(--gold);color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center;flex:none">${i + 1}</div><b style="color:var(--navy);font-size:1.02rem;flex:1">${esc(p.name)}</b><a href="${LIB}" target="_blank" rel="noopener" style="font-size:.8rem">Career library</a></div>`
        + (e.after.length ? sub('After school') + e.after.map(row).join('') : '') + (e.grad.length ? sub('After graduation') + e.grad.map(row).join('') : '');
    }).filter(Boolean);
    if (!parts.length) return '';
    return `<div class="card"><h3>Entrance exams to plan for</h3><div class="mute" style="font-size:.85rem;margin-bottom:4px">For each of your top careers, the exams to plan for after school and after graduation. Dates checked against official sites on ${LAST}.</div>${parts.join('')}${noteHtml || '<div class="ins" style="margin-top:12px"><b>Please check the official website of each exam</b> before you apply. Dates, eligibility and exam patterns change every year.</div>'}</div>`;
  }

  /* ---------- counsellor only: career area (free report) -> paths, colleges ---------- */
  const AREA_PATHS = { eng: ['mech', 'elec', 'civil'], comp: ['swe', 'ds', 'cyb'], arch: ['archi'], health: ['doc', 'dent', 'allied'], life: ['bio'], agri: ['agri'], design: ['design', 'film'], media: ['journ'], biz: ['mgmt', 'hr'], fin: ['ca', 'bank'], law: ['law'], civil: ['civils'], teach: ['teach'], counsel: ['psy', 'social'], defence: ['defence', 'police'], sports: ['sport'], hosp: ['hotel'] };
  const ENG = ['IIT Madras', 'IIT Delhi', 'IIT Bombay', 'IIT Kanpur', 'IIT Kharagpur'], COL = ['Hindu College, Delhi', 'Miranda House, Delhi', 'Hans Raj College, Delhi', 'Kirori Mal College, Delhi', "St. Stephen's College, Delhi"];
  const NIRF = (label, list) => ({ label, list, src: 'NIRF 2025' });
  const AREA_COL = {
    eng: [NIRF('Engineering', ENG)], comp: [NIRF('Engineering', ENG)],
    arch: [NIRF('Architecture and Planning', ['IIT Roorkee', 'NIT Calicut', 'IIT Kharagpur', 'IIEST Shibpur', 'Jamia Millia Islamia'])],
    health: [NIRF('Medical (check that the institute offers MBBS: this list also has postgraduate institutes)', ['AIIMS Delhi', 'PGIMER Chandigarh', 'Christian Medical College (Tamil Nadu)', 'JIPMER Puducherry', 'SGPGIMS Lucknow']), NIRF('Dental', ['AIIMS Delhi', 'Saveetha Institute (Chennai)', 'Maulana Azad Institute of Dental Sciences', 'Dr. D. Y. Patil Vidyapeeth', 'Manipal College of Dental Sciences, Manipal'])],
    law: [NIRF('Law', ['NLSIU Bengaluru', 'National Law University, Delhi', 'NALSAR Hyderabad', 'WB National University of Juridical Sciences', 'Gujarat National Law University'])],
    biz: [NIRF('Management (for MBA, after graduation)', ['IIM Ahmedabad', 'IIM Bangalore', 'IIM Kozhikode', 'IIT Delhi', 'IIM Lucknow'])],
    fin: [NIRF('Management (for MBA, after graduation)', ['IIM Ahmedabad', 'IIM Bangalore', 'IIM Kozhikode', 'IIT Delhi', 'IIM Lucknow'])],
    media: [NIRF('Colleges overall', COL)], teach: [NIRF('Colleges overall', COL)], counsel: [NIRF('Colleges overall', COL)], life: [NIRF('Colleges overall', COL)], civil: [NIRF('Colleges overall', COL)],
    defence: [{ label: 'Where officers train', src: 'official notices', list: ['National Defence Academy, Khadakwasla (Pune)', 'Indian Naval Academy, Ezhimala (B.Tech awarded by JNU)', 'IMA, INA, AFA and OTA (after CDS)'] }]
  };
  const NOTE = { defence: 'Check his or her age against the NDA birth-date window, and whether Physics, Chemistry and Maths are taken for the Navy and Air Force routes.' };
  function staffBlock(areas, stream) {
    const seen = {}, out = areas.map(a => {
      const pids = AREA_PATHS[a.id] || [], after = [], grad = [];
      pids.forEach(pid => { const e = forPath(pid, stream); e.after.forEach(x => { if (!seen[x.n + 'a']) { seen[x.n + 'a'] = 1; after.push(x); } }); e.grad.forEach(x => { if (!seen[x.n + 'g']) { seen[x.n + 'g'] = 1; grad.push(x); } }); });
      const col = AREA_COL[a.id] || [];
      if (!after.length && !grad.length && !col.length) return '';
      const li = l => l.map(x => `<li data-ex="${esc(x.id || '')}">${esc(x.n)}<span class="nswatch"></span> <span class="muted">· ${esc(x.w)}</span></li>`).join('');
      return `<tr><th style="width:32%">${esc(a.name)}</th><td>${after.length ? `<b>After school:</b><ul style="margin:2px 0 6px;padding-left:18px">${li(after)}</ul>` : ''}${grad.length ? `<b>After graduation:</b><ul style="margin:2px 0 6px;padding-left:18px">${li(grad)}</ul>` : ''}${col.map(c => `<b>${esc(c.label)}, ${esc(c.src)} order:</b><ol style="margin:2px 0 6px;padding-left:20px">${c.list.map(n => `<li>${esc(n)}</li>`).join('')}</ol>`).join('')}${NOTE[a.id] ? `<div class="muted small">${esc(NOTE[a.id])}</div>` : ''}</td></tr>`;
    }).filter(Boolean);
    if (!out.length) return '';
    return `<div class="card staffp noprint"><h2>Talking points: exams and colleges <span class="tag w">staff only, hidden from the child</span></h2><p class="muted small" style="margin:0 0 6px">For each of the top career areas. Exam dates checked on official sites on ${LAST}. Colleges are in NIRF India Rankings 2025 order, not a popularity measure. Areas with no verified entries are left out.</p><table class="gaptbl">${out.join('')}</table></div>`;
  }
  /* ---------- live-check flags (browser only): exams whose official page changed, or could not be opened ---------- */
  if (typeof document !== 'undefined' && typeof fetch === 'function') {
    let W = null;
    const mark = () => {
      if (!W) return;
      document.querySelectorAll('[data-ex]').forEach(el => {
        const id = el.getAttribute('data-ex'), sp = el.querySelector('.nswatch'); if (!sp) return;
        const t = W.review.includes(id) ? ' <span style="background:#FCE7E9;color:#9F1239;border-radius:99px;padding:1px 8px;font-size:.74rem;font-weight:600">Dates changed on the official site: please check it</span>' : '';
        if (sp.innerHTML !== t) sp.innerHTML = t;
      });
    };
    fetch('/api/career/exam-watch/public').then(r => r.ok ? r.json() : null).then(d => { if (d && Array.isArray(d.review)) { W = d; mark(); new MutationObserver(() => mark()).observe(document.body, { childList: true, subtree: true }); } }).catch(() => {});
  }
  g.NSROUTES = { LAST, LIB, forPath, studentBlock, staffBlock };
})(typeof window !== 'undefined' ? window : globalThis);
