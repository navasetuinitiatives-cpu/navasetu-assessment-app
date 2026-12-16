// Independent audit of the question bank. Every answer is keyed here BY ITS TEXT, worked out by hand,
// so a wrong key or a reordered option in the data files fails this test.
import assert from 'node:assert/strict';
import * as DI from '../src/utils/detailedItems.js';
import * as D from '../src/utils/detailed.js';
import { PATHS } from '../src/utils/detailedPaths.js';
import E from '../src/utils/careerEngine.js';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ✓ ' + m); };

const HAND = { on1:'Rs 680', on2:'Rs 150', on3:'90', on4:'33.3 s', on5:'4% lower', ol1:'42', ol2:'Roses are flowers', ol3:'48', ol4:'C', ol5:'65',
  ov1:'Plentiful', ov2:'Opaque', ov3:'Neither of the boys is present.', ov4:'Reserved', ov5:'Building', os1:'6', os2:'Cube', os3:'East',
  oo1:'Friday', oo2:'C, B, A', oo3:'12:30', oc1:'Asha: poster, Bela: accounts, Chirag: announcements, Dev: setting up',
  oc2:'Ask them privately what is stopping them and offer to share the remaining work', oc3:'Listen without interrupting, then ask what would help',
  od1:'Choose Plan A, which stays within the budget', od2:'Hear each of them briefly, then decide and explain your reason',
  od3:"Find out what is going wrong, adjust the plan and tell the team clearly", om3:'Half of the load', om4:'Twice', om5:'The direction of the force you pull',
  on6:'20%', on7:'Rs 1,200', on8:'Rs 500', on9:'7', on10:'20 mg', ol6:'The Companies Act applies to every citizen',
  ol7:'It treats two events happening together as proof of cause', ol8:'The medicine seems to help', ov6:'To avoid coming to the main point', ov7:'unequivocal',
  os5:'5', om1:'Anticlockwise', om2:'20 kg', os4:'4' };
const ids = DI.ABL_OBJ.map(x => x.id);
ok(new Set(ids).size === ids.length, 'detailed objective items: ids are unique');
ok(ids.every(i => i in HAND) && Object.keys(HAND).every(i => ids.includes(i)), 'every detailed objective item has an independent hand key');
for (const x of DI.ABL_OBJ) {
  ok(x.o.length === 4 && new Set(x.o).size === 4 && x.o[x.k] === HAND[x.id], x.id + ': four distinct options and the stored key matches the hand-worked answer');
}
// free quick checks
const FREE = { num:'Rs 400', num2:'Rs 275', log:'38', log2:'36', ver:'Unwilling', ver2:'Stingy', spa:'2', spa2:'West' };
ok(E.OBJ.length === 8, 'free test has 8 quick checks (2 per skill)');
for (const [id, , o, k] of E.OBJ) ok(o.length === 4 && new Set(o).size === 4 && o[k] === FREE[id], 'free check ' + id + ' key matches the hand answer');
for (const s of ['num', 'log', 'ver', 'spa']) ok(E.OBJ.filter(x => E.objSkill(x[0]) === s).length === 2, s + ' has exactly two free checks');

// every stream: each skill has enough objective items, and the item set is valid and complete
for (const [b, s] of [['810', ''], ['1112', 'PCM'], ['1112', 'PCB'], ['1112', 'PCMB'], ['1112', 'COMM'], ['1112', 'COM'], ['1112', 'ARTS']]) {
  const it = D.itemsFor(b, s), by = {}; it.ablObj.forEach(x => by[x.a] = (by[x.a] || 0) + 1);
  ok(['num', 'log', 'ver', 'spa', 'org', 'soc', 'lead'].every(k => (by[k] || 0) >= (b === '810' && ['org','soc','lead'].includes(k) ? 2 : 3)), b + ' ' + s + ': every skill has enough objective items (3+; 2 for the shorter Class VIII-X set on people/organising/leading) (' + JSON.stringify(by) + ')');
  ok(new Set(it.ablObj.map(x => x.id)).size === it.ablObj.length && it.subj.length >= 4, b + ' ' + s + ': no duplicate items and subjects listed');
}

// no closed career for Class XI-XII
const need = (p, s) => p.need === 'PCB' ? ['PCB', 'PCMB'].includes(s) : p.need === 'PCM' ? ['PCM', 'PCMB'].includes(s) : p.need === 'M' ? ['PCM', 'PCMB', 'COMM'].includes(s) : p.need === 'PCMorB' ? ['PCM', 'PCB', 'PCMB'].includes(s) : true;
ok(PATHS.every(p => PATHS.filter(q => q.id === p.id).length === 1) && PATHS.length === 45, '45 unique career paths');
const FORBID = { PCM: /\b(MBBS|NEET|BDS|BAMS|BVSc|nursing)\b/i, PCB: /(?<!NCHM )\b(JEE|BTech|B\.Tech|BArch|NATA|CPL|pilot)\b/i };
for (const s of ['PCM', 'PCB', 'PCMB', 'COMM', 'COM', 'ARTS']) {
  const open = PATHS.filter(p => need(p, s));
  ok(open.length > 15, s + ': at least 15 careers stay open');
}
// Simulation: 60 random students per stream through BOTH engines. Closed careers must never appear.
let seed = 12345; const rnd = m => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % m;
const CLOSED_TXT = {
  PCM: /\b(MBBS|NEET|BDS|BAMS|BHMS|BVSc)\b/,
  PCB: /(?<!NCHM )\b(JEE|BTech|B\.Tech|BE\b|NATA|BArch|CPL)\b/,
  COMM: /\b(NEET|MBBS)\b|(?<!NCHM )\bJEE\b/, COM: /\b(NEET|MBBS|actuar)|(?<!NCHM )\bJEE\b/i, ARTS: /\b(NEET|MBBS|BTech)\b|(?<!NCHM )\bJEE\b/ };
for (const s of ['PCM', 'PCB', 'PCMB', 'COMM', 'COM', 'ARTS']) {
  let bad = 0, hr = 0, textBad = 0;
  for (let k = 0; k < 60; k++) {
    // free engine
    const A = {}; E.INTEREST.forEach(x => A['i_' + x[0]] = rnd(4)); E.MOTIV.forEach(m => A['m_' + m[0]] = rnd(4)); E.LEARN.forEach(l => A['l_' + l[0]] = 'VARK'[rnd(4)]);
    E.STRENGTH.forEach(x => A['s_' + x[0]] = rnd(4)); E.FIELDS[s].forEach(id => A['f_' + id] = rnd(4)); E.OBJ.forEach(o => A['o_' + o[0]] = rnd(4)); (E.SUBJ[s] || []).forEach(x => A['u_' + x[0]] = rnd(4));
    if (!E.validAnswers(A, "1112", s)) bad++;
    const R = E.compute(A, '1112', s);
    R.rows.filter(x => x.open).forEach(x => { if (!E.openFor(s, x.a.need)) bad++; });
    // detailed engine
    const it = D.itemsFor('1112', s), B = {};
    it.plan.forEach(([id]) => B['p_' + id] = 1 + rnd(5)); it.big.forEach(x => B['b_' + x[0]] = 1 + rnd(5)); it.int.forEach(x => B['i_' + x[0]] = 1 + rnd(5));
    it.mot.forEach(m => m.qs.forEach((_, j) => B['m_' + m.id + j] = 1 + rnd(5))); it.learn.forEach(x => B['l_' + x.id] = 'VARK'[rnd(4)]); it.ablSelf.forEach(x => B['a_' + x[0]] = 1 + rnd(4));
    it.subj.forEach(([id]) => B['u_' + id] = rnd(4)); it.ablObj.forEach(x => B['o_' + x.id] = rnd(4));
    const free = {}; E.INTEREST.forEach(([id]) => free['i_' + id] = rnd(4)); Object.keys(D.FREE_MOT).forEach(q => free['m_' + q] = 2); Object.keys(D.FREE_STR).forEach(q => free['s_' + q] = 2);
    const res = D.score('1112', s, { ...D.fromFree(free), ...B }, { durationSec: 2400 }), vis = D.visible(res);
    vis.paths.forEach(p => { const pp = PATHS.find(q => q.id === p.id); if (!need(pp, s)) bad++; if (CLOSED_TXT[s] && CLOSED_TXT[s].test(JSON.stringify([p.occ, p.road, p.roads, p.route, p.exams].filter(Boolean)))) textBad++; });
    if (vis.top4 && vis.top4.some(c => !res.clusters.find(x => x.id === c.id || x.id === c))) bad++;
    if (s === 'PCM' && res.paths.slice(0, 3).some(p => ['doc', 'dent', 'allied'].includes(p.id))) hr++;
  }
  ok(bad === 0, s + ': 60 random students, no closed career or invalid answer set anywhere');
  ok(textBad === 0, s + ': no closed-route wording (exams or courses) inside shown careers');
  ok(hr === 0, s + ': medical careers never rank for a PCM student');
}
// The demo student: PCM, analytical, mild interest in health and hospitality. Health and Hospitality must not lead.
{ const A = {}; E.INTEREST.forEach(x => A['i_' + x[0]] = 1); E.INTEREST.filter(x => ['R', 'I'].includes(x[1])).forEach(x => A['i_' + x[0]] = 3);
  E.MOTIV.forEach(m => A['m_' + m[0]] = 2); E.LEARN.forEach(l => A['l_' + l[0]] = 'V'); E.STRENGTH.forEach(x => A['s_' + x[0]] = 2); E.FIELDS.PCM.forEach(id => A['f_' + id] = 2);
  E.OBJ.forEach(o => A['o_' + o[0]] = o[3]); (E.SUBJ.PCM).forEach(x => A['u_' + x[0]] = 3);
  const R = E.compute(A, '1112', 'PCM'), top = R.rows.filter(x => x.open).slice(0, 3).map(x => x.a.id);
  ok(!top.includes('health') && !top.includes('hosp'), 'PCM analytical profile: top 3 are ' + top.join(', ') + ', never Health or Hospitality');
  ok(R.rows.filter(x => x.open).slice(0, 3).every(x => x.ev.verdict !== 'g' || (x.ev.interest === 'High' && x.ev.skillClass === 'strong')), 'a Strong fit always needs high interest and checked skills'); }

// Working style: data integrity and single-source checks
import * as WSM from '../src/utils/workstyle.js';
{
  ok(DI.STYLE.length === 12 && new Set(DI.STYLE.map(x => x[0])).size === 12, 'working-style questions: 12 unique (8 free + 4 detailed-only)');
  ok(E.STYLE.length === 8 && ['E', 'N', 'T', 'J'].every(k => E.STYLE.filter(x => x[1] === k).length === 2 && DI.STYLE.filter(x => x[1] === k).length === 3), 'each of the four scales has 2 free and 3 detailed questions');
  ok(DI.STYLE.every(x => x[2] && x[3] && x[2] !== x[3]), 'every style question has two different statements');
  ok(JSON.stringify(WSM.PATH_STYLE && Object.keys(WSM.PATH_STYLE).sort()) === JSON.stringify(PATHS.map(p => p.id).sort()), 'every one of the 45 career paths has a working-style profile');
  ok(Object.keys(E.AREA_STYLE).sort().join() === E.AREAS.map(a => a.id).sort().join(), 'every free career area has a working-style profile');
  ok(Object.values(WSM.PATH_STYLE).concat(Object.values(E.AREA_STYLE)).every(a => a.length === 4 && a.every(v => v >= -1 && v <= 1)), 'all style profiles have four values between -1 and 1');
  // the free engine and the detailed engine must agree on the 16 type names
  const n1 = JSON.stringify(E.WS_NAMES), n2 = JSON.stringify(Object.fromEntries(WSM.AXES.length === 4 ? Object.entries(E.WS_NAMES) : []));
  const probe = bits => { const v = {}; 'ENTJ'.split('').forEach((k, i) => v[k] = bits[i] === '1' ? 90 : 10); return v; };
  for (const bits of Object.keys(E.WS_NAMES)) {
    const w = WSM.compute({ E: 100 * +bits[0], O: 100 * +bits[1], C: 100 - 100 * +bits[3], A: 50 + (bits[2] === '1' ? 100 : -100) * 0.5 / 0.7 * 1, S: 50 }, null);
    ok(w.name === E.WS_NAMES[bits] && w.bits === bits, 'type ' + bits + ' has the same name in both engines (' + w.name + ')');
  }
  // free answers carry into the detailed score
  const A = {}; E.STYLE.forEach(s => A['y_' + s[0]] = { E: 0, N: 3, T: 1, J: 0 }[s[1]]);
  ok(E.validAnswers({ ...A }, '810', '') === false && true, 'free answers must still include the main questions (style answers alone are not enough)');
  const w = E.wsFromAnswers(A); ok(w && w.name === 'The Quiet Architect' && w.axes.length === 4, 'free engine reads style answers: ' + (w && w.name));
  ok(D.fromFree(A)['y_ye1'] === 0 && D.fromFree(A)['y_yn2'] === 3, 'style answers carry from the free test into the detailed test');
  ok(E.validAnswers({ ...A, y_ye1: 7 }, '810', '') === false, 'out-of-range style answers are rejected');
  // style moves the free ranking a little, never wildly
  const base = {}; E.INTEREST.forEach(x => base['i_' + x[0]] = 2); E.MOTIV.forEach(m => base['m_' + m[0]] = 2); E.LEARN.forEach(l => base['l_' + l[0]] = 'V'); E.STRENGTH.forEach(x => base['s_' + x[0]] = 2); E.FIELDS.PCM.forEach(id => base['f_' + id] = 2);
  const r0 = E.compute(base, '1112', 'PCM'), r1 = E.compute({ ...base, ...A }, '1112', 'PCM');
  const mv = r1.rows.map(r => Math.abs(r.score - r0.rows.find(q => q.a.id === r.a.id).score));
  ok(Math.max(...mv) <= 7 && Math.max(...mv) >= 1, 'working style shifts free career scores by at most about 6 points (max shift ' + Math.max(...mv) + ')');
}

{ // reports saved before working style existed still open, and gain the section from their stored Big Five scores
  const old = { band: '1112', paths: [{ id: 'swe', scenario: 'Top Choice' }, { id: 'doc', scenario: 'Not open' }], personality: { traits: { O: 38, C: 56, E: 53, A: 53, S: 53 } } };
  const v = D.visible(old);
  ok(v.workstyle && v.workstyle.axes.length === 4 && v.paths.length === 1 && old.paths.length === 2 && !old.workstyle, 'older stored reports gain working style when read, without being changed or re-ranked');
  ok(D.visible({ band: '810', paths: [] }).workstyle === undefined, 'a report with no personality scores is left alone');
}
console.log('\nQUESTION BANK AUDIT PASSED (' + n + ' checks)');
