// Pulls career facts (salary, growth, work nature, eligibility, pathways) from NavaSetu's own Career Library
// (https://navasetu.edumilestones.com/global-career-library/) so the report uses the same figures as the website.
// Results are cached in the database for 30 days. If the library is unreachable, the report falls back to the built-in figures.
const BASE = process.env.CAREER_LIBRARY_URL || 'https://navasetu.edumilestones.com/global-career-library';
const TTL_MS = 30 * 24 * 3600e3;
export const LIB_NAME = {
  swe: 'Software Engineering', ds: 'Data Science', cyb: 'Cyber Security', mech: 'Mechanical Engineering', elec: 'Electrical Engineering', civil: 'Civil Engineering',
  archi: 'Architecture', doc: 'Medicine', allied: 'Physiotherapy', dent: 'Dentistry', bio: 'Biotechnology', psy: 'Psychology', social: 'Social Work', teach: 'Teaching',
  law: 'Law', civils: 'Civil Services', defence: 'Defence Services', police: 'Police Services', ca: 'Chartered Accountancy', bank: 'Investment Banking',
  mgmt: 'Entrepreneurship', hr: 'Human Resource Management', mark: 'Digital Marketing', journ: 'Journalism', film: 'Film Making', design: 'Graphic Design',
  hotel: 'Hotel Management', aviation: 'Aviation', sport: 'Sports Management', agri: 'Agriculture', econ: 'Economics'
};
const money = v => String(v == null ? '' : v).replace(/^[^0-9]*/, '').trim();
const arr = (a, n, m) => (Array.isArray(a) ? a : []).slice(0, n).map(x => String(typeof x === 'string' ? x : (x && (x.title || x.description)) || '').slice(0, m)).filter(Boolean);

export function slim(d) {
  const st = d.stats || {}, sal = st.salary || {};
  return {
    salary: { entry: money(sal.entry), median: money(sal.median), senior: money(sal.senior) },
    growth: String(st.jobGrowth || ''), demand: String(st.demandLevel || ''), industries: arr(st.topIndustries, 5, 90), outlook: String(st.futureOutlook || '').slice(0, 300),
    intro: String(d.introduction || '').slice(0, 450),
    who: arr(d.whoShouldPursue, 5, 160),
    nature: String((d.workNature && d.workNature.description) || '').slice(0, 520), activities: arr(d.workNature && d.workNature.examples, 5, 170),
    eligibility: arr(d.eligibility, 5, 220),
    pathways: (Array.isArray(d.pathways) ? d.pathways : []).slice(0, 3).map(p => ({ name: String(p.name || '').slice(0, 80), steps: (p.steps || []).slice(0, 5).map(s => ({ title: String(s.title || '').slice(0, 80), description: String(s.description || '').slice(0, 230) })) })),
    options: arr(d.conventionalOptions, 5, 80), newAge: arr(d.newAgeOptions, 4, 80)
  };
}

async function fetchFromLibrary(name) {
  const body = new URLSearchParams({ 'vars[careerName]': name, 'vars[country]': 'India', 'vars[language]': 'English' });
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 40000);
  try {
    const r = await fetch(BASE + '/backend.php', { method: 'POST', body, signal: ctl.signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', Origin: new URL(BASE).origin, Referer: BASE + '/', 'User-Agent': 'Mozilla/5.0 (compatible; NavaSetuReport/1.0)' } });
    if (!r.ok) throw new Error('library ' + r.status);
    const j = JSON.parse(await r.text());
    if (!j || j.isValid === false || !j.careerData) throw new Error('library: no data');
    return slim(j.careerData);
  } finally { clearTimeout(timer); }
}

// Cached lookup. Never throws: returns null when nothing is available.
export async function getCareer(pool, pathId, { allowFetch = true } = {}) {
  const name = LIB_NAME[pathId]; if (!name) return null;
  try {
    const c = (await pool.query('SELECT data, fetched_at FROM cd_career_cache WHERE name=$1', [name])).rows[0];
    if (c && Date.now() - new Date(c.fetched_at).getTime() < TTL_MS) return { name, ...c.data };
    if (!allowFetch) return c ? { name, ...c.data } : null;
    const d = await fetchFromLibrary(name);
    await pool.query('DELETE FROM cd_career_cache WHERE name=$1', [name]);
    await pool.query('INSERT INTO cd_career_cache (name, data) VALUES ($1,$2)', [name, JSON.stringify(d)]);
    return { name, ...d };
  } catch (e) {
    console.error('careerLibrary:', name, e.message);
    try { const c = (await pool.query('SELECT data FROM cd_career_cache WHERE name=$1', [name])).rows[0]; if (c) return { name, ...c.data }; } catch (x) { /* ignore */ }
    return null;
  }
}
// Warm the cache for a student's best paths, one at a time and politely (the library is AI-generated and rate-limited).
export async function warm(pool, pathIds) {
  for (const id of pathIds) { await getCareer(pool, id); await new Promise(r => setTimeout(r, 1500)); }
}
export async function libFor(pool, result, favId) {
  const ids = [...new Set([favId, ...result.paths.filter(p => p.scenario !== 'Not open').slice(0, 3).map(p => p.id)])].filter(Boolean), out = {};
  for (const id of ids) { const d = await getCareer(pool, id, { allowFetch: id === favId }); if (d) out[id] = d; }
  return out;
}
