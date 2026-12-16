// Counsellor search: looks through NavaSetu's own material only, with plain keyword matching (no AI).
// Sources: the knowledge bank (knowledge/*.txt), the exam list, career paths and cached Career Library facts,
// uploaded resources (title and note) and EduWatch updates.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PATHS } from './detailedPaths.js';
import { LIB_NAME } from './careerLibrary.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../knowledge');
const LABEL = {
  'ug-entrance-guide-jun2026': 'NavaSetu UG Entrance Guide (Jun 2026)', 'nmims-npat-2027': 'NMIMS NPAT 2027 sheet', 'ipmat-compendium-2026': 'IPM / IPMAT compendium',
  'commerce-career-map-2026': 'Commerce Career Map 2026', 'career-in-law': 'Career in Law guide', 'colleges-beyond-nlus-dec2026': 'Colleges beyond NLUs (CLAT)',
  'ibc-admissions-guide-2027': 'International branch campuses in India', 'ivy-league-roadmap': 'Ivy League roadmap', 'ivy-portfolio-blueprint': 'Ivy portfolio blueprint'
};
const STOP = new Set('a an and are as at be by can do does for from has have how i in is it its me my of on or the to what when where which who why with'.split(' '));
// Words that describe the kind of question, not its subject
const GENERIC = new Set('entrance exam exams test tests course courses college colleges career careers best top about after class date dates apply application applications eligibility eligible syllabus admission admissions guide info details list any other others besides accept accepts need needed required student students child which tell show give find get'.split(' '));
const WANTS_EXAM = /^(entranc|exam|test|date|apply|applic|eligib|syllab|admiss)/;
// Everyday words a counsellor may type -> the career paths they mean
const ALIAS = {
  design: ['design'], designer: ['design'], fashion: ['design'], graphic: ['design'], ux: ['design'], nift: ['design'], nid: ['design'],
  architecture: ['archi'], architect: ['archi'], doctor: ['doc'], mbbs: ['doc'], medicine: ['doc'], medical: ['doc', 'allied', 'nursing'], surgeon: ['doc'], dentist: ['dent'], dental: ['dent'], bds: ['dent'],
  engineering: ['swe', 'mech', 'elec', 'civil', 'aero', 'chemeng', 'biomed'], engineer: ['swe', 'mech', 'elec', 'civil', 'aero', 'chemeng', 'biomed'], btech: ['swe', 'mech', 'elec', 'civil', 'aero', 'chemeng', 'biomed'],
  software: ['swe'], coding: ['swe'], programming: ['swe'], computer: ['swe', 'ds', 'cyb'], data: ['ds'], ai: ['ds'], cyber: ['cyb'], mechanical: ['mech'], electrical: ['elec'], electronics: ['elec'], aerospace: ['aero'], pilot: ['aviation', 'defence'], aviation: ['aviation'],
  law: ['law'], lawyer: ['law'], legal: ['law'], advocate: ['law'], clat: ['law'], llb: ['law'], ias: ['civils'], upsc: ['civils'], civil: ['civils', 'civil'],
  army: ['defence'], navy: ['defence'], airforce: ['defence'], nda: ['defence'], defence: ['defence'], police: ['police'], marketing: ['mark'], branding: ['mark'], advertising: ['mark'], bba: ['mgmt', 'mark', 'hr', 'bank'],
  management: ['mgmt'], mba: ['mgmt'], entrepreneur: ['mgmt'], business: ['mgmt'], hr: ['hr'], ca: ['ca'], chartered: ['ca'], accountant: ['ca'], accounting: ['ca'], audit: ['ca'], banking: ['bank'], finance: ['bank'], investment: ['bank'], commerce: ['ca', 'bank', 'mgmt', 'mark', 'cs'],
  teacher: ['teach'], teaching: ['teach'], psychology: ['psy'], psychologist: ['psy'], counsellor: ['psy'], counselling: ['psy'], social: ['social'], journalism: ['journ'], journalist: ['journ'], media: ['journ', 'film'], film: ['film'], animation: ['film'], acting: ['film'],
  hotel: ['hotel'], hospitality: ['hotel'], tourism: ['hotel'], nurse: ['nursing'], nursing: ['nursing'], pharmacy: ['pharm'], pharmacist: ['pharm'], vet: ['vet'], veterinary: ['vet'], ayush: ['ayush'], ayurveda: ['ayush'],
  sports: ['sport'], fitness: ['sport'], agriculture: ['agri'], economics: ['econ'], research: ['puresci', 'bio'], science: ['puresci', 'bio'], biotech: ['bio'], forensic: ['forensic'], language: ['lang'], translation: ['lang'], history: ['heritage'], archaeology: ['heritage'], merchant: ['merchant'], physiotherapy: ['allied'], hospital: ['hospadmin']
};
const stem = t => { let w = t; for (const sfx of ['ing', 'ers', 'er', 'es', 'ed']) if (w.length - sfx.length >= 4 && w.endsWith(sfx)) return w.slice(0, -sfx.length); if (w.length >= 4 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1); return w; };
export const terms = q => [...new Set(String(q || '').toLowerCase().replace(/[^a-z0-9+&. -]/g, ' ').split(/\s+/).map(t => t.replace(/^[.-]+|[.-]+$/g, '')).filter(t => t.length > 1 && !STOP.has(t)))].slice(0, 8);
const rx = w => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const hasAll = (text, stems) => stems.length > 0 && stems.every(w => rx(w).test(text));
const snip = (text, stems, len = 260) => {
  const low = text.toLowerCase(); let at = -1; for (const t of stems) { const i = low.search(rx(t)); if (i >= 0 && (at < 0 || i < at)) at = i; }
  const a = Math.max(0, at - 70); return (a ? '... ' : '') + text.slice(a, a + len).replace(/\s+/g, ' ').trim() + (a + len < text.length ? ' ...' : '');
};

let CHUNKS = null;
export function chunks() {
  if (CHUNKS) return CHUNKS;
  CHUNKS = [];
  let files = []; try { files = fs.readdirSync(DIR).filter(f => f.endsWith('.txt')); } catch (e) { /* no knowledge folder */ }
  for (const f of files) {
    const key = f.replace(/\.txt$/, ''), pages = fs.readFileSync(path.join(DIR, f), 'utf8').split('\f');
    pages.forEach((pg, pi) => {
      const lines = pg.split('\n').map(l => l.replace(/\s{3,}/g, '   ').trimEnd()).filter(l => l.trim()); let buf = '';
      const flush = () => { if (buf.trim().length > 40) CHUNKS.push({ src: LABEL[key] || key, page: pi + 1, text: buf.trim() }); buf = ''; };
      for (const l of lines) { buf += l + ' \n'; if (buf.length > 900) flush(); }
      flush();
    });
  }
  return CHUNKS;
}

export async function toolboxSearch(pool, q, NSEXAMS) {
  const all = terms(q); if (!all.length) return [];
  const wantsExam = all.some(t => WANTS_EXAM.test(t));
  const topics = all.filter(t => !GENERIC.has(t) && !WANTS_EXAM.test(t));
  const stems = topics.map(stem);
  const out = [];
  if (!topics.length) return [{ type: 'Tip', title: 'Add a subject to your question', snippet: 'For example: "entrance exams for design", "NPAT 2027 dates", "colleges that accept CLAT besides NLUs" or "eligibility for NDA".' }];
  // which careers and which exams does the question name?
  const sets = topics.map(t => ALIAS[t] || ALIAS[stem(t)]).filter(Boolean);
  let ids = new Set(sets.flat());
  if (sets.length > 1) { const inter = sets[0].filter(id => sets.every(x => x.includes(id))); if (inter.length) ids = new Set(inter); } // "BBA marketing" means marketing
  if (!ids.size) PATHS.forEach(p => { const nm = p.name.toLowerCase(); if (stems.some(w => w.length >= 5 && rx(w).test(nm))) ids.add(p.id); });
  const pathIds = ids;
  const paths = PATHS.filter(p => pathIds.has(p.id));
  const exams = NSEXAMS ? NSEXAMS.all : [];
  const named = exams.filter(x => topics.some(t => { const k = t.replace(/[^a-z0-9]/g, ''); return k.length >= 3 && (x.id === k || (!ALIAS[t] && x.n.toLowerCase().split(/[^a-z0-9]+/).includes(k))); }));
  const examCard = (x, extra) => ({ type: 'Exam', title: x.n, snippet: x.w + '. ' + x.t + (extra || ''), link: x.u, linkText: 'Official website' });

  // 1. the exam(s) the counsellor named
  named.slice(0, 3).forEach(x => out.push(examCard(x, ' Useful for: ' + x.c.map(k => (PATHS.find(p => p.id === k) || {}).name || k).join(', ') + '.')));
  // 2. entrance routes for a career
  if (paths.length && wantsExam && !named.length) {
    const rel = exams.filter(x => !named.includes(x) && x.c.some(k => pathIds.has(k))).sort((a, b) => b.c.filter(k => pathIds.has(k)).length - a.c.filter(k => pathIds.has(k)).length);
    const label = paths.slice(0, 3).map(p => p.name).join('; ') + (paths.length > 3 ? ' and more' : '');
    if (wantsExam) {
      if (rel.length) { out.push({ type: 'Answer', title: 'Entrance routes for ' + label, snippet: rel.length + ' exam' + (rel.length > 1 ? 's' : '') + ' in the NavaSetu exam list lead to this career. These are the same exams the student report shows. Always confirm dates on the official site.' }); rel.slice(0, 8).forEach(x => out.push(examCard(x))); }
      else out.push({ type: 'Answer', title: 'No verified entrance exam yet for ' + label, snippet: 'The student report says the route is not yet verified for this career. Check the Career library and the colleges\' own admission pages before advising.' });
    }
  }
  // 3. career facts
  let cache = []; try { cache = (await pool.query('SELECT name, data FROM cd_career_cache')).rows; } catch (e) { /* none */ }
  const careerHits = paths.length ? paths.slice(0, 3) : PATHS.filter(p => hasAll([p.name, p.occ, p.duties, (p.road || []).join(' ')].join(' '), stems)).slice(0, 3);
  careerHits.forEach(p => out.push({ type: 'Career', title: p.name, snippet: 'Jobs: ' + p.occ + '. Study path: ' + (p.road || []).join(' > '), link: 'https://navasetu.edumilestones.com/global-career-library/', linkText: 'Career library' }));
  // 4. pages of the NavaSetu guides that contain every subject word
  const isNamed = t => { const k = t.replace(/[^a-z0-9]/g, ''); return named.some(x => x.id === k || x.n.toLowerCase().split(/[^a-z0-9]+/).includes(k)); };
  const core = stems.filter((w, i) => ALIAS[topics[i]] || ALIAS[w] || isNamed(topics[i]));
  const rank = c => stems.filter(w => rx(w).test(c.text)).length * 10 + core.reduce((n, w) => n + Math.min(8, (c.text.toLowerCase().split(w).length - 1)), 0);
  const alt = paths.length ? [...new Set(paths.flatMap(p => p.name.toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 5 && !GENERIC.has(w))))] : [];
  const onCareer = c => !alt.length || named.length || alt.some(w => rx(w).test(c.text));
  let guide = [];
  if (paths.length && wantsExam && !named.length) { // pages that name this career's own exams
    const acr = [...new Set(exams.filter(x => x.c.some(k => pathIds.has(k))).flatMap(x => (x.n.match(/[A-Z]{3,}/g) || [])))].filter(a => !['JEE', 'CUET'].includes(a));
    if (acr.length) guide = chunks().filter(c => alt.some(w => rx(w).test(c.text)) && acr.some(a => new RegExp('\\b' + a + '\\b').test(c.text)));
  } else {
    guide = chunks().filter(c => hasAll(c.text, stems) && onCareer(c));
    if (!guide.length && core.length && core.length < stems.length) guide = chunks().filter(c => hasAll(c.text, core) && onCareer(c));
  }
  guide.sort((a, b) => rank(b) - rank(a));
  const gst = core.length ? core : stems;
  guide.slice(0, 4).forEach(c => out.push({ type: 'Guide', title: c.src + ', page ' + c.page, snippet: snip(c.text, gst, 420) }));
  // 5. uploaded resources and EduWatch
  try {
    (await pool.query('SELECT id,title,description,audience FROM cd_resources')).rows.filter(r => hasAll(r.title + ' ' + (r.description || ''), stems)).slice(0, 3)
      .forEach(r => out.push({ type: r.audience === 'team' ? 'Team resource' : 'Student resource', title: r.title, snippet: r.description || 'Uploaded file. Only its title and note are searched.', resourceId: r.id }));
    (await pool.query('SELECT category,title,link FROM cd_updates WHERE published = true')).rows.filter(r => hasAll(r.category + ' ' + r.title, stems)).slice(0, 3)
      .forEach(r => out.push({ type: 'EduWatch', title: r.title, snippet: r.category, link: r.link || undefined, linkText: 'Open' }));
  } catch (e) { /* tables may be empty */ }
  return out.slice(0, 20);
}
