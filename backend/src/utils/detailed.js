// Scoring for the detailed career report. Pure functions: answers in, result JSON out.
import * as I from './detailedItems.js';
import * as WS from './workstyle.js';
import { CLUSTERS, PATHS, SCENARIO_TXT, STREAM_SUBJECTS } from './detailedPaths.js';
import E from './careerEngine.js'; // the free questionnaire's engine: its answers are Part A of the detailed report

const r0 = x => Math.round(x);
const clamp = x => Math.max(0, Math.min(100, x));
export const bandOfClass = c => (['VIII', 'IX', 'X'].includes(c) ? '810' : ['XI', 'XII'].includes(c) ? '1112' : null);
export const STREAM_KEYS = ['PCM', 'PCB', 'PCMB', 'COMM', 'COM', 'ARTS'];
const OPEN = { ANY: () => true, PCM: s => ['PCM', 'PCMB'].includes(s), PCB: s => ['PCB', 'PCMB'].includes(s), PCMorB: s => ['PCM', 'PCB', 'PCMB'].includes(s), M: s => ['PCM', 'PCMB', 'COMM'].includes(s) };
const level = v => (v >= 75 ? 'Very High' : v >= 60 ? 'High' : v >= 40 ? 'Average' : 'Low');
const lvNum = l => ({ 'Very High': 3, High: 2, Average: 1, Low: 0 }[l]);

// ---- Two-part design -------------------------------------------------------------------------------------------------
// Part A = the free Learning Curve questionnaire (every student answers it first). Part B = the extra questions below.
// The detailed report scores A + B together, so nothing is asked twice and each scale still rests on the same number of items
// as a fresh long questionnaire would (8 interest items per theme for XI-XII, 6 for VIII-X; 4 per work value; 3 per skill; 12 learning).
export const FREE_MOT = { creativity: 'creativity', helping: 'social', independence: 'independence', stability: 'structure', challenge: 'pace' }; // free id -> detailed id
export const FREE_STR = { num: 'num', log: 'log', ver: 'ver', spa: 'spa', peo: 'soc', org: 'org' };                                           // free id -> detailed id
const B_INT = { R: ['r5', 'r7', 'r8', 'r3', 'r6'], I: ['i4', 'i5', 'i7', 'i6', 'i8'], A: ['a3', 'a7', 'a8', 'a4', 'a5'], S: ['s5', 's6', 's7', 's8', 's4'], E: ['e4', 'e5', 'e6', 'e7', 'e8'], C: ['c4', 'c5', 'c6', 'c7', 'c8'] }; // not repeats of the free items
const B_SKIP_SELF = ['sn1', 'sl1', 'sv1', 'so1', 'sp1', 'sc1']; // covered by the free "strengths" ratings
const FREE_LEARN = ['l1', 'l2', 'l3', 'l4'];                     // the free questionnaire already asks these four

// Free answers -> the detailed scale (1-5). Only used to feed the detailed score; free answers themselves are never altered.
export function fromFree(free) {
  const f = free || {}, up = v => 1 + (v * 4) / 3, o = {};
  for (const [id] of E.INTEREST) o['fi_' + id] = up(f['i_' + id]);
  for (const [fid, did] of Object.entries(FREE_MOT)) o['fm_' + did] = up(f['m_' + fid]);
  for (const [fid, did] of Object.entries(FREE_STR)) o['fs_' + did] = up(f['s_' + fid]);
  // free quick checks (two per skill): the share answered correctly, and how many there were, so they count as that many more objective items
  for (const sk of ['num', 'log', 'ver', 'spa']) { const its = E.OBJ.filter(x => E.objSkill(x[0]) === sk && Number.isInteger(f['o_' + x[0]])); if (its.length) { o['fo_' + sk] = its.filter(x => f['o_' + x[0]] === x[3]).length / its.length; o['fon_' + sk] = its.length; } }
  FREE_LEARN.forEach(k => { o['l_' + k] = f['l_' + k.toUpperCase()]; });
  // working-style answers from the free test carry over under the same ids
  for (const [id] of E.STYLE) if (Number.isInteger(f['y_' + id])) o['y_' + id] = f['y_' + id];
  return o;
}
// Is the stored free questionnaire complete and valid for this student? Returns { ok, band, stream, answers }.
export function freeStatus(lead) {
  const cls = String((lead && lead.class_label) || '').split('-')[0], band = bandOfClass(cls), stream = band === '1112' ? (lead.stream || '') : '';
  const ok = !!band && (band === '810' || STREAM_KEYS.includes(stream)) && !!lead.answers && E.validAnswers(lead.answers, E.bandOf(cls), stream);
  return { ok, band, stream, answers: ok ? lead.answers : null };
}

// Which skills matter for the careers open to each stream. Skills a stream's careers do not use are asked about lightly (or not at all).
// A skill is only dropped from a stream's questions if NO career open to that stream uses it (so nothing a student can actually take is under-measured).
export const dropFor = stream => { const used = new Set(PATHS.filter(p => OPEN[p.need](stream)).flatMap(p => p.abl)); return I.ABL.map(a => a[0]).filter(k => !used.has(k)); };
// Part B: the questions still to be asked. (Class is VIII-X -> '810', XI-XII -> '1112'.)
export function itemsFor(band, stream) {
  const n = band === '810' ? 3 : 5, drop = band === '810' ? [] : dropFor(stream);
  return {
    plan: I.PLAN, big: I.BIG, style: I.STYLE_EXTRA,
    int: I.INT.filter(x => B_INT[x[1]].slice(0, n).includes(x[0])),
    mot: I.MOT.map(([id, name, qs]) => ({ id, name, qs: Object.values(FREE_MOT).includes(id) ? qs.slice(1) : qs })),
    learn: I.LEARN.filter(x => !FREE_LEARN.includes(x[0])).map(([id, q, o]) => ({ id, q, o })),
    ablSelf: I.ABL_SELF.filter(x => !B_SKIP_SELF.includes(x[0])).filter(x => !drop.includes(x[1]) || (x[1] === 'mech' && x[0] === 'sm1')),
    ablObj: I.ABL_OBJ.filter(q => (band === '1112' || q.lv === 1) && !drop.includes(q.a) && (band === '810' ? !q.st : (!q.st || q.st.includes(stream)) && !(q.ex || []).includes(stream))).map(({ id, a, q, o }) => ({ id, a, q, o })),
    subj: band === '810' ? I.SUBJ.b810 : (I.SUBJ[stream] || [])
  };
}

// Every required answer present and in range? Returns '' if fine, else a message.
export function validate(band, stream, A) {
  if (!A || typeof A !== 'object') return 'No answers received.';
  const it = itemsFor(band, stream);
  const lik = v => Number.isInteger(v) && v >= 1 && v <= 5;
  for (const [id] of it.plan) if (!lik(A['p_' + id])) return 'Please answer every question in the planning section.';
  for (const x of it.big) if (!lik(A['b_' + x[0]])) return 'Please answer every personality question.';
  for (const x of it.int) if (!lik(A['i_' + x[0]])) return 'Please answer every interest question.';
  for (const m of it.mot) m.qs.forEach((_, k) => { if (!lik(A['m_' + m.id + k])) throw new Error('mot'); });
  return '';
}
export function missing(band, stream, A) {
  try { const m = validate(band, stream, A); if (m) return m; } catch (e) { return 'Please answer every question about work values.'; }
  const it = itemsFor(band, stream), lik = v => Number.isInteger(v) && v >= 1 && v <= 5;
  for (const x of it.learn) if (!['V', 'A', 'R', 'K'].includes(A['l_' + x.id])) return 'Please answer every learning-style question.';
  for (const x of it.ablSelf) if (!lik(A['a_' + x[0]])) return 'Please answer every skills question.';
  for (const x of it.ablObj) if (!Number.isInteger(A['o_' + x.id]) || A['o_' + x.id] < 0 || A['o_' + x.id] > 3) return 'Please answer every quick-check question.';
  for (const [id] of it.subj) if (!lik(A['u_' + id])) return 'Please rate every subject.';
  return '';
}

const avgPct = (arr) => clamp(((arr.reduce((a, b) => a + b, 0) / arr.length) - 1) / 4 * 100);

// Forced-choice style answers (0-3, 3 = right pole) -> {E,N,T,J} 0-100, or null if none were answered
function styleFromAnswers(A) {
  const out = {}; let any = false;
  for (const k of ['E', 'N', 'T', 'J']) {
    const v = I.STYLE.filter(x => x[1] === k && Number.isInteger(A['y_' + x[0]])).map(x => A['y_' + x[0]]);
    if (v.length) { out[k] = v.reduce((a, b) => a + b, 0) / v.length / 3 * 100; any = true; }
  }
  return any ? out : null;
}
export function score(band, stream, A, meta = {}) {
  const it = itemsFor(band, stream);
  // Planning stage
  const planPct = r0(avgPct(it.plan.map(([id]) => A['p_' + id])));
  const stage = planPct >= 75 ? 'Planned' : planPct >= 55 ? 'Aware' : planPct >= 35 ? 'Exploring' : 'Unaware';
  // Personality: Big Five. Reverse-keyed items flipped; trait N reported as Emotional Steadiness (100 - Neuroticism)
  const rawB = it.big.map(x => A['b_' + x[0]]);
  const big = {};
  for (const tr of I.TRAITS) {
    const v = it.big.filter(x => x[1] === tr).map(x => (x[3] ? 6 - A['b_' + x[0]] : A['b_' + x[0]]));
    big[tr] = r0(avgPct(v));
  }
  big.N = 100 - big.N; // steadiness
  const pers = { O: big.O, C: big.C, E: big.E, A: big.A, S: big.N };
  const type = '';
  const ws = WS.compute(pers, styleFromAnswers(A));
  // Interests
  const theme = {};
  const themeB = {};
  for (const t of I.THEME_ORDER) {
    const b = it.int.filter(x => x[1] === t).map(x => A['i_' + x[0]]), f = E.INTEREST.filter(x => x[1] === t).map(x => A['fi_' + x[0]]).filter(v => v != null);
    theme[t] = r0(avgPct(b.concat(f))); if (b.length && f.length) themeB[t] = [r0(avgPct(f)), r0(avgPct(b))];
  }
  // Motivators
  const mot = {};
  for (const m of it.mot) mot[m.id] = r0(avgPct(m.qs.map((_, k) => A['m_' + m.id + k]).concat(A['fm_' + m.id] != null ? [A['fm_' + m.id]] : [])));
  // Learning style
  const lc = { V: 0, A: 0, R: 0, K: 0 }, lids = I.LEARN.map(x => x[0]).filter(id => lc[A['l_' + id]] !== undefined);
  lids.forEach(id => lc[A['l_' + id]]++);
  const learn = Object.fromEntries(Object.keys(lc).map(k => [k, r0(lc[k] / lids.length * 100)]));
  // Abilities: self-rating (all) blended 50:50 with objective check where one exists
  const abl = {};
  let objTotal = 0, objRight = 0;
  for (const [id, name, desc] of I.ABL) {
    const self = avgPct(it.ablSelf.filter(x => x[1] === id).map(x => A['a_' + x[0]]).concat(A['fs_' + id] != null ? [A['fs_' + id]] : []));
    const objItems = I.ABL_OBJ.filter(q => q.a === id && it.ablObj.some(o => o.id === q.id));
    let val = self, objPct = null;
    if (objItems.length) {
      const nF = A['fo_' + id] != null ? (A['fon_' + id] || 1) : 0, nAll = objItems.length + nF;
      const right = objItems.filter(q => A['o_' + q.id] === q.k).length + (nF ? A['fo_' + id] * nF : 0);
      objPct = right / nAll * 100; objTotal += nAll; objRight += right;
      const wObj = nAll >= 3 ? 0.6 : 0.5; // measured performance counts a little more than self-rating when there are enough questions
      val = (1 - wObj) * self + wObj * objPct;
    }
    abl[id] = { name, desc, self: r0(self), objective: objPct == null ? null : r0(objPct), score: r0(val), level: level(val) };
  }
  // Subject confidence (0-100)
  const sub = {};
  for (const [id, name] of it.subj) sub[id] = { name, score: r0((A['u_' + id] - 1) / 4 * 100) };
  const subOf = k => {
    if (sub[k]) return sub[k].score;
    const fb = { phy: 'sci', chem: 'sci', bio: 'sci', his: 'soc', pol: 'soc', geo: 'soc', eco: 'soc', acc: 'math', bst: 'soc', psy: 'soc' }[k];
    return fb && sub[fb] ? sub[fb].score : null;
  };
  const motAvg = Object.values(mot).reduce((a, b) => a + b, 0) / 7;

  const themeFit = th => { const e = Object.entries(th), w = e.reduce((n, [, x]) => n + x, 0); return e.reduce((n, [t, x]) => n + x * theme[t], 0) / w; };
  // The first skill listed for a career is its main one: it counts more than the others (3 skills 40/30/30, 2 skills 55/45).
  const ablFit = list => { const w = list.length === 3 ? [.4, .3, .3] : list.length === 2 ? [.55, .45] : list.map(() => 1 / list.length); return list.reduce((n, k, i) => n + w[i] * abl[k].score, 0); };
  const TH_TRAIT = { R: { S: .5, C: .5 }, I: { O: .6, C: .4 }, A: { O: 1 }, S: { A: .5, E: .5 }, E: { E: .6, C: .2, S: .2 }, C: { C: 1 } };
  const persFit = th => { let n = 0, w = 0; for (const [k, x] of Object.entries(th)) for (const [tr, y] of Object.entries(TH_TRAIT[k])) { n += x * y * pers[tr]; w += x * y; } return n / w; };
  const personalityBoost = () => 0;

  // Clusters. Scores are spread around the student's own average so that real differences show, and (Class XI-XII) a cluster with no career open to the chosen subjects is never listed.
  const mean = l => l.reduce((x, y) => x + y, 0) / l.length;
  const rawClusters = CLUSTERS.map(c => {
    const cps = PATHS.filter(p => p.cluster === c.id), styleFitC = cps.reduce((n, p) => n + WS.fit(ws, p.id), 0) / cps.length;
    const psy = 0.62 * themeFit(c.themes) + 0.18 * styleFitC + 0.20 * (c.mot.reduce((n, k) => n + mot[k], 0) / c.mot.length);
    const sk = ablFit(c.abl);
    return { id: c.id, name: c.name, desc: c.desc, score: clamp(0.65 * psy + 0.35 * sk + personalityBoost(c)) };
  });
  const cl = Object.fromEntries(rawClusters.map(c => [c.id, c])); // raw scores feed the path scoring below
  const openPathOf = (p, stm) => (band === '810' ? true : OPEN[p.need](stm));
  const openClusters = rawClusters.filter(c => PATHS.some(p => p.cluster === c.id && openPathOf(p, stream)));
  const mC = mean(openClusters.map(c => c.score));
  const clusters = openClusters.map(c => ({ id: c.id, name: c.name, desc: c.desc, score: r0(clamp(mC + 1.8 * (c.score - mC))) })).sort((a, b) => b.score - a.score);
  const top4 = clusters.slice(0, 4).map(c => c.id);

  // Career paths: raw interest and skill scores first, then spread around the student's own average over the paths open to them
  const rawPath = p => {
    const clusterMot = CLUSTERS.find(c => c.id === p.cluster).mot;
    // Interest 52%, working style 18% (Big Five trait-to-interest fit is folded into it), work values 15%, cluster context 15%.
    const psyRaw = 0.52 * themeFit(p.themes) + 0.18 * (0.75 * WS.fit(ws, p.id) + 0.25 * persFit(p.themes)) + 0.15 * (clusterMot.reduce((n, k) => n + mot[k], 0) / clusterMot.length) + 0.15 * (0.5 * cl[p.cluster].score + 0.5 * motAvg);
    let skRaw = ablFit(p.abl);
    const ss = p.subj.map(subOf).filter(v => v != null);
    if (ss.length) skRaw = 0.8 * skRaw + 0.2 * (ss.reduce((a, b) => a + b, 0) / ss.length);
    return { psyRaw, skRaw };
  };
  // Routes and occupations that depend on the subjects: a Class XI-XII student is shown only what their combination allows.
  const hasPM = stm => ['PCM', 'PCMB'].includes(stm), hasMaths = stm => ['PCM', 'PCMB', 'COMM'].includes(stm);
  const tailor = (p, stm) => {
    let occ = p.occ, road = p.road.slice();
    if (band === '1112') {
      if (p.id === 'swe' && !hasPM(stm)) road[0] = 'BCA, BSc Computer Science or IT, or a diploma with certifications';
      if (p.id === 'cyb' && !hasPM(stm)) road[0] = 'BCA or BSc with a security specialisation, then certifications';
      if (p.id === 'ds' && !hasPM(stm)) road[0] = 'BSc Statistics or Data Science, BA/BSc Economics, or BBA with analytics';
      if (p.id === 'aviation' && !hasPM(stm)) { occ = 'Airline operations, logistics manager, supply-chain analyst'; road[0] = 'BBA Logistics, BSc Aviation or airport management'; }
      if (p.id === 'bank' && !hasMaths(stm)) { occ = 'Banker, investment analyst, financial planner'; road[0] = 'BCom, BBA Finance or BA Economics'; road[1] = 'MBA Finance or CFA'; }
      if (p.id === 'agri' && !hasPM(stm)) road[0] = 'BSc Agriculture, Food Technology, Forestry or Environmental Science';
      if (p.id === 'bio' && !hasPM(stm)) road[0] = 'BSc Biotechnology, Microbiology or Life Sciences';
      if (p.id === 'defence' && !hasPM(stm)) { occ = 'Army officer and other defence services officer'; road[0] = 'After Class 12: NDA (UPSC) Army wing, open to any stream. After graduation: CDS (IMA, OTA), AFCAT ground duties and other graduate entries; the JAG entry after an LLB'; }
    }
    return { occ, road };
  };
  const evalAll = (stm, allOpen) => {
    const raws = PATHS.map(p => ({ p, ...rawPath(p), open: allOpen ? true : OPEN[p.need](stm) }));
    const op = raws.filter(r => r.open), mP = mean(op.map(r => r.psyRaw)), mS = mean(op.map(r => r.skRaw));
    return raws.map(({ p, psyRaw, skRaw, open }) => {
      const psy = r0(clamp(mP + 2.0 * (psyRaw - mP))), sk = r0(clamp(mS + 1.6 * (skRaw - mS))), pl = level(psy), sl = level(sk), a = lvNum(pl), b = lvNum(sl);
      let scen = a >= 2 && b >= 2 ? 'Top Choice' : a >= 2 && b === 1 ? 'Good Choice' : a >= 2 ? 'Develop' : a === 1 && b >= 1 ? 'Optional' : a === 1 ? 'Explore' : b >= 2 ? 'Explore' : b === 1 ? 'Optional' : 'Avoid';
      if (a === 0 && b <= 1) scen = 'Avoid';
      const tl = tailor(p, stm);
      return { id: p.id, name: p.name, styleFit: WS.fit(ws, p.id), cluster: p.cluster, clusterName: cl[p.cluster].name, psy, psyLevel: pl, skills: sk, skillsLevel: sl, scenario: open ? scen : 'Not open', comment: open ? SCENARIO_TXT[scen] : SCENARIO_TXT['Not open'], need: p.need, occ: tl.occ, rank: 0.55 * psy + 0.45 * sk,
        duties: p.duties, road: tl.road, sal: p.sal, skillsPay: p.skillsPay, req: p.abl.map(k => ({ id: k, name: abl[k].name, score: abl[k].score, level: abl[k].level })), _psyRaw: psyRaw };
    });
  };
  const sortPaths = l => l.sort((a, b) => (a.scenario === 'Not open') - (b.scenario === 'Not open') || b.rank - a.rank);
  const paths = sortPaths(evalAll(stream, band === '810'));
  // "Top Choice" is kept for the few best matches (at most 5), so it keeps its meaning; the rest of the strong matches read "Good Choice"
  let topSeen = 0;
  for (const p of paths) if (p.scenario === 'Top Choice') { if (++topSeen > 5) { p.scenario = 'Good Choice'; p.comment = SCENARIO_TXT['Good Choice']; } }
  const openPaths = paths.filter(p => p.scenario !== 'Not open');
  const sdP = Math.sqrt(mean(openPaths.map(p => Math.pow(p._psyRaw - mean(openPaths.map(q => q._psyRaw)), 2))));
  const flat = sdP < 2.5;

  // Optional-subject appeal: a blend of interest themes, skills and the student's own subject ratings (0-100)
  const OPT = {
    Psychology: [() => theme.S, () => abl.soc.score, () => theme.I], Sociology: [() => theme.S, () => abl.ver.score, () => theme.I],
    Economics: [() => abl.num.score, () => abl.log.score, () => theme.C], Languages: [() => abl.ver.score, () => theme.A, () => subOf('lang')],
    'Fine Arts': [() => theme.A, () => abl.spa.score, () => subOf('art')], Mathematics: [() => abl.num.score, () => abl.log.score, () => subOf('math')],
    'Computer Science': [() => abl.log.score, () => theme.I, () => subOf('comp')], 'Informatics Practices': [() => abl.log.score, () => theme.I, () => subOf('comp')],
    Entrepreneurship: [() => theme.E, () => abl.lead.score, () => mot.independence], 'Artificial Intelligence': [() => abl.log.score, () => theme.I, () => subOf('comp')], History: [() => abl.ver.score, () => theme.I, () => theme.S], Yoga: [() => theme.R, () => abl.org.score, () => mot.structure], Biology: [() => theme.I, () => theme.S, () => subOf('bio')], 'Physical Education': [() => theme.R, () => subOf('pe'), () => abl.lead.score]
  };
  const optScore = nm => { const v = (OPT[nm] || []).map(f => f()).filter(x => x != null && !isNaN(x)); return v.length ? r0(v.reduce((a, b) => a + b, 0) / v.length) : null; };

  // Class VIII-X: which senior-secondary stream suits best (score = mean of the top 6 paths open to that stream)
  let streamAdvice = null;
  if (band === '810') {
    const map = { Humanities: 'ARTS', Commerce: 'COMM', 'Commerce-NoMaths': 'COM', 'Science-Maths': 'PCM', 'Science-Bio': 'PCB' };
    const PROF = { Humanities: { th: ['S', 'A', 'E'], ab: ['ver', 'soc'] }, Commerce: { th: ['C', 'E'], ab: ['num', 'org', 'lead'] }, 'Commerce-NoMaths': { th: ['C', 'E', 'S'], ab: ['ver', 'org', 'soc'] }, 'Science-Maths': { th: ['I', 'R'], ab: ['num', 'log', 'spa'] }, 'Science-Bio': { th: ['I', 'S'], ab: ['log', 'ver', 'num'] } };
    const LABEL = { Humanities: 'Humanities', Commerce: 'Commerce with Maths', 'Commerce-NoMaths': 'Commerce without Maths', 'Science-Maths': 'Science-Maths', 'Science-Bio': 'Science-Bio' };
    const mean = l => l.reduce((a, b) => a + b, 0) / l.length;
    streamAdvice = Object.entries(map).map(([name, s]) => {
      const pr = PROF[name], open = evalAll(s, false).filter(r => r.scenario !== 'Not open').map(r => ({ ...r, _th: PATHS.find(p => p.id === r.id).themes }));
      const match = x => { const tot = Object.values(x._th).reduce((a, b) => a + b, 0) || 1; return pr.th.reduce((n, t) => n + (x._th[t] || 0), 0) / tot; };
      const ranked = open.slice().sort((a, b) => (b.rank + 25 * match(b)) - (a.rank + 25 * match(a)));
      const base = mean(ranked.slice(0, 6).map(p => p.rank));
      const fit = 0.5 * mean(pr.th.map(t => theme[t])) + 0.5 * mean(pr.ab.map(k => abl[k].score));
      const key = { Humanities: ['soc', 'eng', 'lang'], Commerce: ['math', 'soc', 'eng'], 'Commerce-NoMaths': ['soc', 'eng', 'comp'], 'Science-Maths': ['math', 'sci', 'comp'], 'Science-Bio': ['sci', 'math', 'pe'] }[name];
      const sj = key.map(subOf).filter(v => v != null), subj = sj.length ? mean(sj) : fit;
      const closed = PATHS.filter(p => !OPEN[p.need](s)).map(p => p.name);
      return { stream: LABEL[name], code: s, score: r0(clamp(0.5 * fit + 0.25 * base + 0.25 * subj)), openCount: open.length, totalCount: PATHS.length, closedNames: closed, ...STREAM_SUBJECTS[name], optScores: STREAM_SUBJECTS[name].opt.map(n => ({ name: n, score: optScore(n) })).filter(x => x.score != null).sort((a, b) => b.score - a.score), topPaths: ranked.slice(0, 3).map(p => p.name) };
    }).sort((a, b) => b.score - a.score);
  }

  // Quality / consistency flags (shown to the counsellor only)
  const flags = [];
  const lik = Object.keys(A).filter(k => /^(i_|a_|m_|u_)/.test(k)).map(k => A[k]);
  const sd = Math.sqrt(lik.reduce((n, v) => n + Math.pow(v - lik.reduce((a, b) => a + b, 0) / lik.length, 2), 0) / lik.length);
  if (lik.length && sd < 0.5) flags.push('Almost every rating is the same, so answers may not be thoughtful.');
  if (meta.durationSec != null && meta.durationSec < (band === '810' ? 480 : 600)) flags.push('Completed unusually fast (' + Math.round(meta.durationSec / 60) + ' min).');
  const selfHigh = Object.values(abl).filter(a => a.objective != null && a.self - a.objective >= 40).map(a => a.name);
  if (selfHigh.length) flags.push('Self-rating is much higher than the quick-check score for: ' + selfHigh.join(', ') + '.');
  const all5 = lik.filter(v => v === 5).length / lik.length;
  if (all5 > 0.6) flags.push('More than 60% of ratings are the highest value.');

  const THN = { R: 'Doer', I: 'Thinker', A: 'Creator', S: 'Helper', E: 'Leader', C: 'Organiser' };
  const clash = Object.entries(themeB).filter(([, [f, b]]) => Math.abs(f - b) >= 45).map(([k]) => THN[k]);
  if (clash.length >= 2) flags.push('The free and detailed interest answers disagree strongly for: ' + clash.join(', ') + '.');
  const accq = rawB.reduce((a, b) => a + b, 0) / rawB.length;
  if (accq > 4.2) flags.push('Agreed with almost every personality statement, including opposite ones.');
  if (flat) flags.push('The profile is flat: no career path stands out clearly. Treat the ranking as a starting point for discussion.');
  if (objTotal >= 10 && objRight / objTotal < 0.3) flags.push('Quick-check scores are very low overall (' + objRight + ' of ' + objTotal + ' right). The student may have rushed, or may need support with fundamentals.');
  if (openPaths.length >= 3 && openPaths[0].rank - openPaths[2].rank < 2) flags.push('The top three careers are within 2 points of each other. Treat them as equals, not a ranking.');
  // Favourite path = best open path with Top Choice/Good Choice; counsellor can override
  const fav = paths.find(p => p.scenario !== 'Not open') || paths[0];
  paths.forEach(p => { delete p._psyRaw; });
  return { band, flat, stream, stage: { name: stage, pct: planPct }, personality: { model: 'big5', traits: pers }, workstyle: ws, interests: theme, motivators: mot, learning: learn, abilities: abl, subjects: sub, clusters, top4, paths, streamAdvice, favourite: fav.id, flags };
}
// What a student (or the report) may see: for Class XI-XII, careers closed by the chosen subjects are removed completely (no scores shown).
// Class VIII-X keeps every career, because the stream is not chosen yet.
// Reports stored before the working-style section existed get it worked out from their saved Big Five scores when they are read (nothing stored is changed or re-ranked).
const withStyle = r => (r && !r.workstyle && r.personality && r.personality.traits ? { ...r, workstyle: WS.compute(r.personality.traits, null) } : r);
export function visible(result) {
  result = withStyle(result);
  if (!result || result.band !== '1112' || !Array.isArray(result.paths)) return result;
  const paths = result.paths.filter(p => p.scenario !== 'Not open');
  return { ...result, paths, closedCount: result.paths.length - paths.length };
}
export const pathInfo = id => PATHS.find(p => p.id === id);
export const clusterInfo = id => CLUSTERS.find(c => c.id === id);
