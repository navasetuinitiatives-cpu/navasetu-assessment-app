// Round trip for a counsellor-finalised report: export the computed result as a data file, then take back an edited file
// (e.g. after iterating in the NavaSetu Assessment Desk). Only the scores a counsellor may legitimately change are accepted,
// everything else (texts, careers, library facts, routes) is kept from the computed original, so a file can never inject content.
import { SCENARIO_TXT } from './detailedPaths.js';

export const FORMAT = 'navasetu-detailed-result', VERSION = 1;
const level = v => (v >= 75 ? 'Very High' : v >= 60 ? 'High' : v >= 40 ? 'Average' : 'Low');
const lvNum = l => ({ 'Very High': 3, High: 2, Average: 1, Low: 0 }[l]);
const SCEN = ['Top Choice', 'Good Choice', 'Optional', 'Develop', 'Explore', 'Avoid'];
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const pct = v => { const n = num(v); return n != null && n >= 0 && n <= 100 ? Math.round(n) : null; };
const ruleScen = (psy, sk) => {
  const a = lvNum(level(psy)), b = lvNum(level(sk));
  let s = a >= 2 && b >= 2 ? 'Top Choice' : a >= 2 && b === 1 ? 'Good Choice' : a >= 2 ? 'Develop' : a === 1 && b >= 1 ? 'Optional' : a === 1 ? 'Explore' : b >= 2 ? 'Explore' : b === 1 ? 'Optional' : 'Avoid';
  if (a === 0 && b <= 1) s = 'Avoid';
  return s;
};

// The file the counsellor downloads. It carries no name or contact detail of the child.
export function buildExport(row) {
  const r = row.result;
  return { format: FORMAT, version: VERSION, detailedId: row.id, band: row.band, stream: row.stream || '', exportedAt: new Date().toISOString(), basedOn: row.replaced ? 'final' : 'computed',
    note: 'Edit only the scores. Keep every id as it is. Levels, ranking and the top four clusters are worked out again when the file is uploaded.', result: r };
}

// Merge an uploaded file onto the computed original. Returns { result, warnings }; throws Error(message) on a hard problem.
export function applyFile(original, file, row) {
  const bad = m => { throw new Error(m); };
  if (!file || typeof file !== 'object' || file.format !== FORMAT) bad('This is not a NavaSetu report data file. Download one from the review pop-up first.');
  if (file.version !== VERSION) bad('This data file is from a different version. Download a fresh one and edit that.');
  if (Number(file.detailedId) !== Number(row.id)) bad('This data file belongs to another student. Download it from this student\'s own review pop-up.');
  const f = file.result; if (!f || typeof f !== 'object') bad('The data file has no result section.');
  const out = JSON.parse(JSON.stringify(original)), warnings = [];
  // personality, interests, motivators, learning style
  if (f.personality && f.personality.traits) { const t = out.personality.traits; flat2(f.personality.traits, Object.keys(t), 'Personality trait', t, bad); }
  if (f.interests) flat2(f.interests, Object.keys(out.interests), 'Interest type', out.interests, bad);
  if (f.motivators) flat2(f.motivators, Object.keys(out.motivators), 'Work value', out.motivators, bad);
  if (f.learning) { flat2(f.learning, Object.keys(out.learning), 'Learning style', out.learning, bad); const sum = Object.values(out.learning).reduce((a, b) => a + b, 0); if (Math.abs(sum - 100) > 3) warnings.push(`Learning style shares add up to ${sum}, not 100.`); }
  // abilities: the score is editable, the level follows it
  if (f.abilities) for (const [k, v] of Object.entries(f.abilities)) {
    if (!out.abilities[k]) bad(`Unknown skill "${k}".`);
    const sc = pct(v && typeof v === 'object' ? v.score : v); if (sc == null) bad(`Skill "${k}" needs a score from 0 to 100.`);
    out.abilities[k].score = sc;
  }
  for (const a of Object.values(out.abilities)) a.level = level(a.score);
  // clusters: scores editable, order follows
  if (f.clusters) { const m = new Map(out.clusters.map(c => [c.id, c])); for (const c of f.clusters) { const t = m.get(c && c.id); if (!t) bad(`Unknown cluster "${c && c.id}".`); const sc = pct(c.score); if (sc == null) bad(`Cluster "${c.id}" needs a score from 0 to 100.`); t.score = sc; } }
  out.clusters.sort((a, b) => b.score - a.score);
  const ids = new Set(out.clusters.map(c => c.id));
  if (Array.isArray(f.top4) && f.top4.length) { if (f.top4.length !== 4 || new Set(f.top4).size !== 4 || f.top4.some(x => !ids.has(x))) bad('The top four clusters must be four different cluster ids from this report.'); out.top4 = f.top4.slice(); }
  else out.top4 = out.clusters.slice(0, 4).map(c => c.id);
  // paths: scores editable, levels and rank follow; the verdict follows the rule unless the file sets it on purpose
  const pm = new Map(out.paths.map(p => [p.id, p]));
  for (const p of f.paths || []) {
    const t = pm.get(p && p.id); if (!t) bad(`Unknown career path "${p && p.id}".`);
    if (t.scenario === 'Not open') { if (p.scenario && p.scenario !== 'Not open') bad(`"${t.name}" is not open to this student\'s subjects and cannot be opened.`); continue; }
    if (p.psy !== undefined) { const v = pct(p.psy); if (v == null) bad(`Interest fit for "${t.name}" must be 0 to 100.`); t.psy = v; }
    if (p.skills !== undefined) { const v = pct(p.skills); if (v == null) bad(`Skills fit for "${t.name}" must be 0 to 100.`); t.skills = v; }
    if (p.scenario !== undefined) { if (!SCEN.includes(p.scenario)) bad(`Verdict for "${t.name}" must be one of: ${SCEN.join(', ')}.`); if (p.scenario !== t.scenario) t._set = p.scenario; } // a verdict the file merely repeats is not an override
  }
  let topSeen = 0;
  for (const t of out.paths) {
    if (t.scenario === 'Not open') continue;
    t.psyLevel = level(t.psy); t.skillsLevel = level(t.skills); t.rank = 0.55 * t.psy + 0.45 * t.skills;
    const rule = ruleScen(t.psy, t.skills);
    if (t._set && t._set !== rule) warnings.push(`"${t.name}": the verdict was set to ${t._set} by hand; the scores alone would give ${rule}.`);
    t._hand = !!t._set; t.scenario = t._set || rule; delete t._set; t.comment = SCENARIO_TXT[t.scenario] || t.comment;
  }
  out.paths.sort((a, b) => (a.scenario === 'Not open') - (b.scenario === 'Not open') || b.rank - a.rank);
  for (const t of out.paths) { if (t.scenario === 'Top Choice' && ++topSeen > 5) { if (t._hand) warnings.push(`More than five paths are marked Top Choice (${t.name}). Top Choice is meant for the few best matches.`); else { t.scenario = 'Good Choice'; t.comment = SCENARIO_TXT['Good Choice']; } } delete t._hand; }
  // favourite: must be an open path
  if (f.favourite) { const t = pm.get(f.favourite); if (!t || t.scenario === 'Not open') bad('The favourite path must be one of the paths open to this student.'); out.favourite = f.favourite; }
  else if (!out.paths.some(p => p.id === out.favourite && p.scenario !== 'Not open')) out.favourite = (out.paths.find(p => p.scenario !== 'Not open') || out.paths[0]).id;
  // read-only consistency checks on the final result (warnings, never blocking)
  const open = out.paths.filter(p => p.scenario !== 'Not open'), fav = open.find(p => p.id === out.favourite);
  if (fav && !['Top Choice', 'Good Choice'].includes(fav.scenario)) warnings.push(`The favourite path "${fav.name}" is marked ${fav.scenario}, not Top or Good Choice.`);
  const cl = out.clusters; if (cl[3] && cl[4] && cl[3].score === cl[4].score) warnings.push(`${cl[3].name} and ${cl[4].name} are tied for the fourth cluster.`);
  const lr = Object.entries(out.learning).sort((a, b) => b[1] - a[1]); if (lr[1] && lr[0][1] === lr[1][1]) warnings.push('Two learning styles are tied at the top, so the headline learning style is a coin toss.');
  for (const t of open) { const c = out.clusters.find(x => x.id === t.cluster); if (c && out.top4.includes(c.id) && t.psyLevel === 'Average' && open.filter(x => x.cluster === c.id).every(x => x.psyLevel === 'Average')) warnings.push(`Cluster ${c.name} is in the top four, but its career interest fit is only Average.`); }
  out.final = { at: new Date().toISOString() };
  return { result: out, warnings: [...new Set(warnings)] };
}

function flat2(src, keys, label, into, bad) {
  for (const k of Object.keys(src)) { if (!keys.includes(k)) bad(`Unknown ${label.toLowerCase()} "${k}".`); const v = pct(src[k]); if (v == null) bad(`${label} "${k}" must be a number from 0 to 100.`); into[k] = v; }
}
