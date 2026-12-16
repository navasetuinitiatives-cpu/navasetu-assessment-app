// Browser-level test (jsdom) of career.html and the Learning Curve tab inside admin.html, against the real routers.
process.env.JWT_SECRET = 'test-secret'; process.env.NODE_ENV = 'test';
import express from 'express'; import assert from 'assert'; import fs from 'fs'; import jwt from 'jsonwebtoken'; import crypto from 'crypto';
import { newDb } from 'pg-mem'; import { JSDOM } from 'jsdom';
const { createCareerRouter } = await import('../src/routes/career.js'); const { createMasterRouter } = await import('../src/routes/master.js'); const { createOpsRouter } = await import('../src/routes/ops.js'); const { pool: realPool } = await import('../src/config/database.js'); const settingsRouter = (await import('../src/routes/settings.js')).default;
const db = newDb(); const { Pool } = db.adapters.createPg(); const pool = new Pool();
const sql = fs.readFileSync(new URL('../src/migrations/schema.sql', import.meta.url), 'utf8');
await pool.query(`CREATE TABLE users (id uuid PRIMARY KEY, email text, full_name text, role text, status text DEFAULT 'active', password_hash text, phone_number text, display_title text, profile_photo text, city text, state text, lead_status text DEFAULT 'fresh_lead', assigned_to uuid, deleted_at timestamp, created_at timestamp DEFAULT now())`);
await pool.query(`CREATE TABLE schools (id uuid PRIMARY KEY, name text, district text, state text, contact_name text, contact_phone text, contact_email text, status text DEFAULT 'active', assigned_to uuid, lead_status text DEFAULT 'fresh_lead', created_at timestamp DEFAULT now())`);
await pool.query(`CREATE TABLE platform_settings (id int PRIMARY KEY, org_name text, logo_data text, logo_mime text, updated_by uuid, updated_at timestamp)`); await pool.query(`INSERT INTO platform_settings (id, org_name) VALUES (1,'NavaSetu Initiatives')`);
for (const st of sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS cd_schools')).split(';').filter(x => x.trim())) { try { await pool.query(st); } catch (e) { if (!/\bschools\b/.test(st)) throw e; } }
const admin = crypto.randomUUID(), couns = crypto.randomUUID();
await pool.query("INSERT INTO users (id,email,full_name,role) VALUES ($1,'a@x.in','Boss','platform_admin'),($2,'c@x.in','Asha','counsellor')", [admin, couns]);
realPool.query = pool.query.bind(pool);
const app = express(); app.use(express.json()); app.use(express.static(new URL('../public', import.meta.url).pathname, { index: false })); app.use('/api/career', createCareerRouter(pool)); app.use('/api/master', createMasterRouter(pool)); app.use('/api/ops', createOpsRouter(pool)); app.use('/api/settings', settingsRouter);
app.get('/api/leads-stub', (q, r) => r.json({ leads: [] }));
const srv = app.listen(0); const base = 'http://127.0.0.1:' + srv.address().port;
const sign = (id, role) => jwt.sign({ userId: id, email: 'x', role }, 'test-secret', { expiresIn: '1h' });
const H = t => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }), TA = sign(admin, 'platform_admin'), TC = sign(couns, 'counsellor');
const post = (p, b, t) => fetch(base + '/api/career' + p, { method: 'POST', headers: H(t || ''), body: JSON.stringify(b) }).then(r => r.json());
const sc = (await post('/admin/schools', { name: 'Demo School', code: 'DEMO', headcount: { IX: 10 } }, TA)).school;
await fetch(base + '/api/career/admin/schools/' + sc.id, { method: 'PATCH', headers: H(TA), body: JSON.stringify({ consent: { by: 'Principal' }, isOpen: true }) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const open = async (path, pre) => {
  let html = await (await fetch(base + path.split('?')[0])).text(); html = html.replace(/<link[^>]*>/g, '').replace(/<script src="https:[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url: base + path, runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, beforeParse(w) { w.scrollTo = () => {}; w.alert = () => {}; w.confirm = () => true; w.fetch = (u, o) => fetch(new URL(u, base), o); w.errs = []; w.addEventListener('error', e => w.errs.push(e.message)); pre && pre(w); } });
  await wait(900); return dom.window;
};
const ok = (c, m) => { assert(c, m); console.log('  ✓', m); };

// ---- student journey: a school link is the PAID path (register -> free questions -> detailed questions) ----
const E = (await import('../src/utils/careerEngine.js')).default;
let w = await open('/career.html?school=demo'), d = w.document;
ok(d.getElementById('app').textContent.includes('Demo School') && d.getElementById('roll') && d.getElementById('spw') && !d.getElementById('tocheck'), 'school link opens the register/log-in screen for Demo School');
d.getElementById('go').click(); ok(d.getElementById('err').textContent, 'empty form is blocked');
d.getElementById('name').value = 'Riya Sharma'; d.getElementById('cls').value = 'IX'; d.getElementById('section').value = 'b'; d.getElementById('roll').value = '18'; d.getElementById('spw').value = 'secret1'; d.getElementById('consent').checked = true; d.getElementById('go').click(); await wait(700);
let pages = 0; while (d.querySelector('.progress') && pages < 14) { pages++; for (const q of new Set([...d.querySelectorAll('.opt')].map(b => b.dataset.q))) { const bs = [...d.querySelectorAll(`.opt[data-q="${q}"]`)]; bs[(q.length + pages) % bs.length].click(); } d.getElementById('go').click(); await wait(60); }
await wait(900);
const kid = (await pool.query("SELECT * FROM cd_leads WHERE student_name='Riya Sharma'")).rows[0], dd = kid && (await pool.query('SELECT * FROM cd_detailed WHERE lead_id=$1', [kid.id])).rows[0];
ok(kid && kid.source === 'school' && kid.answers && dd && dd.status === 'draft' && pages >= 6, 'school student registers, answers the free questions and is on the paid path (detailed questions next)');
ok(pages >= 7 && !!E.OBJ.length, 'the four quick checks are part of the questions');

// seed one anonymous (old-style) submission so the Review/Report tabs and staff views still have data to show
const rnd0 = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const seedAns = {}; E.expectedIds('810', '').forEach(id => { seedAns[id] = id.startsWith('l_') ? 'VARK'[Math.floor(rnd0() * 4)] : Math.floor(rnd0() * 4); });
const seeded = await post('/submit', { schoolCode: 'DEMO', name: 'Riya Sharma', classLabel: 'IX', section: 'B', roll: '17', answers: seedAns, startedAt: Date.now() - 600000, submittedAt: Date.now() });
const code = seeded.resultCode;
const subs = (await (await fetch(base + '/api/career/admin/submissions?schoolId=' + sc.id, { headers: H(TC) })).json()).submissions;
await fetch(base + '/api/career/admin/approve', { method: 'POST', headers: H(TC), body: JSON.stringify({ ids: [subs[0].id] }) });
await post('/school-lead', { schoolCode: 'DEMO', roll: '17', resultCode: code, contactName: 'Mr Sharma', mobile: '9811122233', email: 'p@x.in', consent: true });
w = await open('/career.html'); ok(w.document.getElementById('phone'), 'public demo mode still asks for parent phone + consent');
// logo from the app's existing settings
await pool.query("UPDATE platform_settings SET logo_data=$1, logo_mime='image/png' WHERE id=1", [Buffer.alloc(300, 7).toString('base64')]);
for (const url of ['/career.html', '/career.html?school=DEMO']) {
  w = await open(url); w.document.getElementById('tablogin').click(); await wait(100);
  const fg = w.document.getElementById('forgot'); ok(!!fg, 'Forgot password link is on the login page (' + url + ')'); fg.click(); await wait(100);
  ok(!!w.document.getElementById('rcode') && !!w.document.getElementById('rpw') && /Forgot your password/.test(w.document.getElementById('app').textContent), 'clicking Forgot password opens the reset form');
  w.document.getElementById('rstback').click(); await wait(100); ok(!!w.document.getElementById('lpw') || !!w.document.getElementById('spw'), 'Back to log in returns to the login form');
  w.document.getElementById('forgot').click(); await wait(100);
  w.document.getElementById('rid').value = 'x@y.com'; w.document.getElementById('rcode').value = 'ZZZZ-ZZZZ'; w.document.getElementById('rpw').value = 'newpass1'; w.document.getElementById('rstgo').click(); await wait(500);
  ok(/not valid|expired/.test(w.document.getElementById('err').textContent), 'a wrong code shows a clear message');
}
w = await open('/career.html?school=DEMO'); ok(w.document.querySelector('header.top img[data-brand-logo]'), 'logo uploaded in HR Panel replaces the crest in the student app');
await pool.query('UPDATE platform_settings SET logo_data=NULL');

// ---- admin: Learning Curve tab ----
const adminFlow = async (tok, isAdm) => {
  const aw = await open('/admin.html', w => { w.localStorage.setItem('navasetu_admin_token', tok); }); const ad = aw.document;
  ok(ad.getElementById('app').style.display === 'block', (isAdm ? 'admin' : 'counsellor') + ' enters the HR Panel');
  ad.getElementById('navCareer').click(); await wait(800);
  const txt = () => ad.getElementById('cdRoot').textContent;
  if (isAdm) {
    ok(txt().includes('Demo School') && txt().includes('/career.html?school=DEMO'), 'Career tab lists the school and its student link');
    ok(!!ad.getElementById('cdadd'), 'admin sees "Add a school"');
    ok([...ad.querySelectorAll('#cdRoot [data-cdt]')].map(b => b.textContent.trim()).join('|') === 'Schools|School dashboard', 'Learning Curve has Schools and School dashboard only (school leads live in the main Leads tab)');
    ok(txt().includes('Students per class and class-wise links') && txt().includes('/career.html?school=DEMO&class='), 'school page shows the single link and class-wise links');
    ad.getElementById('navCodes').click(); await wait(900); { const t = ad.getElementById('codesRoot').textContent; ok(t.includes('Create access codes') && t.includes('Codes issued') && !t.includes('Reports to review'), 'Access Codes sits on the main panel'); }
    ad.getElementById('navReports').click(); await wait(900); { const t = ad.getElementById('reportsRoot').textContent; ok(t.includes('Riya Sharma') && !t.includes('Create access codes'), 'Reports to review sits on the main panel and lists the student'); }
    ad.getElementById('navLibrary').click(); await wait(900);
    ok([...ad.querySelectorAll('#libraryRoot [data-cdt]')].map(b => b.textContent.trim()).join('|') === 'EduWatch|Student resources|Team resources (counsellors only)', 'EduWatch and Resources are combined on the main panel');
    ad.querySelector('#libraryRoot [data-cdt="res"]').click(); await wait(800); ok(!!ad.getElementById('cdrsv'), 'Student resources section opens');
    { const W = aw, lt = () => ad.getElementById('libraryRoot').textContent, f = new W.File(['%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF'], 'guide.pdf', { type: 'application/pdf' }); ad.getElementById('cdrt').value = 'UI Guide'; Object.defineProperty(ad.getElementById('cdrf'), 'files', { value: [f] });
      ad.getElementById('cdrsv').click(); await wait(1500); ok(lt().includes('UI Guide'), 'a PDF uploaded from the admin panel appears in the Resources list: ' + lt().slice(-300)); ok(ad.body.textContent.includes('Resource uploaded'), 'every admin save or upload shows an acknowledgement toast');
      ad.querySelector('#libraryRoot [data-cdt="team"]').click(); await wait(800); ok(!lt().includes('UI Guide'), 'team resources do not list the student resources');
      const png = new W.File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8])], 'brochure.png', { type: 'image/png' }); ad.getElementById('cdrt').value = 'Team Brochure'; Object.defineProperty(ad.getElementById('cdrf'), 'files', { value: [png] });
      ad.getElementById('cdrsv').click(); await wait(1500); ok(lt().includes('Team Brochure'), 'a brochure image can be added as a team-only resource'); }
    ad.getElementById('navTemplates').click(); await wait(900); { const t = ad.getElementById('templatesRoot').textContent; ok(t.includes('Send access code') && t.includes('Intro and process: Classes VIII-X') && t.includes('School: send class-wise links'), 'Templates tab shows the starter set: ' + t.slice(0, 300)); }
    ad.getElementById('navCareer').click(); await wait(500); ok(!ad.querySelector('#cdRoot [data-cdt="sleads"]'), 'the School leads sub-tab is gone from Learning Curve');
  } else {
    ok(![...ad.querySelectorAll('#cdRoot [data-cdt]')].some(b => /lead/i.test(b.textContent)) && !ad.getElementById('cdadd'), 'counsellor has no school-leads tab and cannot add schools');
    ad.getElementById('navReports').click(); await wait(900); ok(ad.getElementById('reportsRoot').textContent.includes('Reports to review'), 'counsellor sees Reports on the main panel');
    ad.getElementById('navLibrary').click(); await wait(900); ok(ad.querySelectorAll('#libraryRoot [data-cdt]').length === 0 && !ad.getElementById('cdrsv') && ad.getElementById('libraryRoot').textContent.includes('counsellors only'), 'counsellor only sees team resources and cannot upload');
    ad.getElementById('navToolbox').click(); await wait(700); ok(ad.querySelectorAll('#toolboxRoot [data-cdt]').length === 3 && ad.getElementById('tbQ'), 'counsellor has a Toolbox with search and three tabs');
    ad.querySelector('#toolboxRoot [data-cdt="links"]').click(); await wait(500); { const t = ad.getElementById('toolboxRoot').textContent; ok(t.includes('Career library') && t.includes('Career boosters') && t.includes('India online admissions') && t.includes('NMIMS NPAT 2027') === false && t.includes('Symbiosis SET'), 'Toolbox links: career library, boosters, India admissions and every exam'); }
  }
  // new admin panel: home blobs and the master sheet
  await wait(300); const home = ad.getElementById('homeRoot').textContent;
  ok(home.includes('leads assigned') || home.includes('My leads'), 'Home shows the counsellor blobs: ' + home.slice(0, 200));
  ad.getElementById('navLeads').click(); await wait(900);
  ok(ad.getElementById('masterRoot').textContent.includes('Learning Curve students') || ad.getElementById('masterRoot').textContent.includes('All'), 'Leads tab shows the master sheet');
  const nameCell = ad.querySelector('#masterRoot tbody tr td:first-child'); if (nameCell) {
  nameCell.click(); await wait(1200);
  const lp = ad.getElementById('leadPage'); ok(lp && lp.textContent.includes('Communication history') && lp.textContent.includes('Log a communication') && lp.textContent.includes('Email from NavaSetu') && lp.textContent.includes('Calendar events') && lp.textContent.includes('Plan taken') && lp.textContent.includes('Plan progress'), 'clicking a lead opens its full page: ' + (lp ? lp.textContent.slice(0, 160) : 'none'));
  ok(lp.querySelectorAll('.xTab').length === 6 && lp.querySelector('#xCat') && !lp.querySelector('#xCatGo') && lp.querySelector('#lpCall') === null && lp.querySelector('#xPr') && lp.querySelector('#xMsgB'), 'lead page has the CRM-style header and six tabs (with Assessment) and the category dropdown in the header');
  lp.querySelector('.xTab[data-t="mail"]').click(); ok(lp.querySelector('#xSu') && lp.querySelector('#xFi') && lp.querySelector('.xRc'), 'Emails tab has recipients, subject, message and attachments');
  lp.querySelector('.xTab[data-t="time"]').click(); ok(lp.querySelector('#xCm') && lp.querySelector('#cmS'), 'Timeline tab has the comment box and the log form');
  lp.querySelector('#cmS').value = 'Called parent'; lp.querySelector('#cmB').value = 'Wants evening slot'; lp.querySelector('#cmGo').click(); await wait(1200);
  ok(ad.getElementById('leadPage').textContent.includes('Called parent'), 'logged communication appears in the history');
  ad.getElementById('leadPage').querySelector('.cmi').click(); await wait(100); ok(ad.querySelector('.mdl') && ad.querySelector('.mdl').textContent.includes('Wants evening slot'), 'clicking a communication opens a pop-up with its details'); ad.querySelector('.mdl').remove();
  ad.getElementById('lpBack').click(); await wait(300); }
  return { aw, ad, txt };
};
let { ad, txt, aw } = await adminFlow(TA, true);
ok(aw.errs.length === 0, 'no JS errors in the admin tab: ' + aw.errs.join('; '));
({ ad, txt, aw } = await adminFlow(TC, false)); ok(aw.errs.length === 0, 'no JS errors for counsellor: ' + aw.errs.join('; '));
// staff view of one student's report
const subRow = (await (await fetch(base + '/api/career/admin/submissions?schoolId=' + sc.id, { headers: H(TC) })).json()).submissions[0];
const w3 = await open('/career.html?review=sub:' + subRow.id, w0 => w0.localStorage.setItem('navasetu_admin_token', TC)); await wait(500);
const t3 = w3.document.getElementById('app').textContent; ok(t3.includes('Riya Sharma') && t3.includes('Your interest profile') && t3.includes('staff view') && !t3.includes('Book a free 15-minute call'), 'staff open the student report from the panel');
const w4 = await open('/career.html?review=sub:' + subRow.id); ok(w4.document.getElementById('app').textContent.includes('sign in'), 'no staff sign-in, no report');

// signed-in student: log in again and land on the dashboard, then open the report from it
{
  const sid = crypto.randomUUID(), ST = sign(sid, 'individual');
  const sd = (await (await fetch(base + '/api/career/admin/submissions/' + subRow.id, { headers: H(TC) })).json()).submission;
  await fetch(base + '/api/career/lead', { method: 'POST', headers: H(ST), body: JSON.stringify({ studentName: 'Dash Kid', schoolName: 'Hill School', classLabel: 'IX', parentName: 'Parent X', parentPhone: '9811100022', consentAt: new Date().toISOString(), topAreas: [], answers: sd.answers }) });
  { const wn = await open('/career.html', w0 => w0.localStorage.setItem('ns_career_token', ST)); await wait(500);
    ok(!wn.document.getElementById('app').textContent.includes('Your top career matches') && wn.localStorage.getItem('ns_career_token') === null, 'a shared link opens the registration page, never a previous student\'s session'); }
  const w5 = await open('/career.html?resume=1', w0 => w0.localStorage.setItem('ns_career_token', ST)); await wait(500);
  const t5 = w5.document.getElementById('app').textContent;
  ok(t5.includes('Your top career matches') && t5.includes('Your counsellor') && t5.includes('NavaSetu Career Counselling Team') && t5.includes('Connect with us to find the plan that suits you') && t5.includes('Already have an access code?') && t5.includes('8448835109') && !/Career library|Career boosters|EduWatch|eduWatch|Ask anything|India colleges|Abroad colleges/i.test(t5) && t5.includes('Dash, your future'), 'logged-in student lands on a lean dashboard: no library, boosters, EduWatch or colleges');
  ok(w5.document.getElementById('logoutLink').style.display !== 'none', 'dashboard shows log out');
  w5.document.querySelector('.dsh .gbtn[data-nav="report"]').click(); await wait(200);
  const ap = w5.document.getElementById('app'), rt = ap.textContent;
  ok(rt.includes('Your top career areas') && rt.includes('What you enjoy most') && rt.includes('Your strengths') && rt.includes('What drives you and how you learn'), 'dashboard opens the lean free snapshot');
  ok(!rt.includes('Based on your answers to') && !/\bpaid\b/i.test(rt), 'no question counts and no "paid" wording');
  ok(rt.includes('Go deeper: your full career roadmap') && ['Detailed report', 'Your dashboard', 'Career assessment', 'Career library', 'Career boosters', 'Admissions', 'EduWatch'].every(x => [...ap.querySelectorAll('.gdtabs button')].some(b => b.textContent === x)), 'preview tabs include the report, dashboard, library, boosters, admissions and EduWatch');
  ok(ap.querySelectorAll('#gd_rep .shot').length === 11 && /OLD EDITION/.test(ap.querySelector('#gd_ew').textContent) && /SAMPLE REPORT/.test(ap.querySelector('#gd_rep').textContent), 'full sample report pages and the old EduWatch edition are marked as previews');
  ok(!ap.querySelector('a[href*="global-career-library"],a[href*="career-boosters"]'), 'no live links to the library or boosters from the free page');
  ok(rt.includes('Connect with us to find the plan that suits you') && rt.includes('8556840001') && !rt.includes('Based on'), 'free page invites a consultation and shows both numbers');
  w5.document.querySelector('[data-gd="ew"]').click();
  ok(w5.document.getElementById('gd_ew').classList.contains('on') && !w5.document.getElementById('gd_rep').classList.contains('on'), 'preview tabs switch');
}
console.log('\nUI TESTS PASSED'); srv.close(); process.exit(0);
