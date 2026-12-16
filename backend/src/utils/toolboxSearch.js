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
export const terms = q => [...new Set(String(q || '').toLowerCase().replace(/[^a-z0-9+&. -]/g, ' ').split(/\s+/).map(t => t.replace(/^[.-]+|[.-]+$/g, '')).filter(t => t.length > 1 && !STOP.has(t)))].slice(0, 8);
export const score = (text, ts) => {
  const low = text.toLowerCase(); let n = 0, hit = 0;
  for (const t of ts) { const c = low.split(t).length - 1; if (c) { hit++; n += 1 + Math.min(c, 4) * 0.3; } }
  return hit === ts.length ? n + 2 : hit ? n * 0.5 : 0; // all terms present ranks first
};
const snip = (text, ts, len = 260) => {
  const low = text.toLowerCase(); let at = -1; for (const t of ts) { const i = low.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; }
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
  const ts = terms(q); if (!ts.length) return [];
  const out = [];
  // 1. knowledge bank
  chunks().map(c => ({ c, s: score(c.text, ts) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 6)
    .forEach(({ c, s }) => out.push({ type: 'Guide', s, title: c.src + ', page ' + c.page, snippet: snip(c.text, ts, 420) }));
  // 2. exams
  if (NSEXAMS) NSEXAMS.all.map(x => ({ x, s: score([x.n, x.t, x.w, x.id, x.c.map(k => (PATHS.find(p => p.id === k) || {}).name || k).join(' ')].join(' '), ts) })).filter(r => r.s > 0).sort((a, b) => b.s - a.s).slice(0, 5)
    .forEach(({ x, s }) => out.push({ type: 'Exam', s: s + 1, title: x.n, snippet: x.w + '. ' + x.t, link: x.u, linkText: 'Official website' }));
  // 3. careers (built-in paths + Career Library facts already fetched)
  let cache = []; try { cache = (await pool.query('SELECT name, data FROM cd_career_cache')).rows; } catch (e) { /* none */ }
  PATHS.map(p => {
    const lib = cache.find(c => c.name === LIB_NAME[p.id]), lt = lib ? JSON.stringify(lib.data) : '';
    return { p, s: score([p.name, p.occ, p.duties, (p.road || []).join(' '), p.skillsPay, lt].join(' '), ts), lt };
  }).filter(r => r.s > 0).sort((a, b) => b.s - a.s).slice(0, 4)
    .forEach(({ p, s }) => out.push({ type: 'Career', s, title: p.name, snippet: 'Jobs: ' + p.occ + '. Study path: ' + (p.road || []).join(' > '), link: 'https://navasetu.edumilestones.com/global-career-library/', linkText: 'Career library' }));
  // 4. uploaded resources and EduWatch
  try {
    (await pool.query('SELECT id,title,description,audience FROM cd_resources')).rows.map(r => ({ r, s: score(r.title + ' ' + (r.description || ''), ts) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 4)
      .forEach(({ r, s }) => out.push({ type: r.audience === 'team' ? 'Team resource' : 'Student resource', s: s + 0.5, title: r.title, snippet: r.description || 'Uploaded file. Only its title and note are searched.', resourceId: r.id }));
    (await pool.query('SELECT category,title,link FROM cd_updates WHERE published = true')).rows.map(r => ({ r, s: score(r.category + ' ' + r.title, ts) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3)
      .forEach(({ r, s }) => out.push({ type: 'EduWatch', s, title: r.title, snippet: r.category, link: r.link || undefined, linkText: 'Open' }));
  } catch (e) { /* tables may be empty */ }
  return out.sort((a, b) => b.s - a.s).slice(0, 14).map(({ s, ...r }) => r);
}
