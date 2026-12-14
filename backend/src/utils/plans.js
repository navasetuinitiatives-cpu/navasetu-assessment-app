// NavaSetu plan catalogue (from NAVASETU_PRICING_PLANS). Only the plans this app delivers today are listed; the rest (Talent Tracker,
// Engineering Stream Selector, Career Launchpad, Professional, Career Restart) can be added here later in the same shape.
// A deliverable's `at` says when it counts as ready: 'assess' (answers submitted), 'report' (report released), a stage key
// (marked by the counsellor), or 'dash' (dashboard access).
const D = (at, t) => ({ at, t });
const FB = { product: 'Foundation Builder', classes: ['VIII', 'IX', 'X'], band: '810' };
const CC = { product: 'Career Compass', classes: ['XI', 'XII'], band: '1112' };

const fbDiscover = [D('assess', 'Complete online career psychometric assessment'), D('report', 'Personal profile: personality, aptitude, interests, motivators and learning style'), D('report', 'Career clusters and emerging areas of career suitability'), D('report', 'Stream and career direction insights'), D('report', 'Detailed career assessment report')];
const fbExplore = [D('s1', '45-minute expert parent-student interpretation session'), D('s1', 'Stream, subject and career exploration guidance'), D('report', 'Career cluster and career path exploration'), D('f1', '1 handholding follow-up to review and clarify academic and career choices')];
const fbNavigate = [D('s2', '60-minute expert parent-student career guidance session'), D('s2', 'Personalised academic and career roadmap'), D('s2', 'Stream and subject selection guidance'), D('s2', 'Career path shortlisting and exploration'), D('s2', 'Personalised student profile-building plan'), D('f2', '1 additional handholding follow-up')];
const ccDiscover = [D('assess', 'Complete online career psychometric assessment'), D('report', 'Career personality, interest, motivator and learning style analysis'), D('report', 'Skills and abilities assessment'), D('report', 'Career cluster and career path recommendations'), D('report', 'Detailed career assessment report')];
const ccExplore = [D('s1', '60-minute expert career interpretation session'), D('s1', 'Personalised interpretation of personality, interests, abilities, motivators and learning preferences'), D('report', 'Career cluster and career path exploration'), D('s1', 'Education and career pathway guidance'), D('f1', '1 handholding follow-up to clarify and refine career choices')];
const ccNavigate = [D('s2', '60-minute personalised career planning session'), D('s2', 'Personalised education-to-career roadmap'), D('s2', 'Course, college and entrance pathway exploration'), D('s2', 'Career path shortlisting and decision support'), D('s2', 'Personalised student profile-building and execution plan'), D('f2', '1 additional handholding follow-up')];

const schoolSess = [D('sc', '15-minute one-to-one counselling session with a NavaSetu counsellor (one slot, which can be changed once)')];
const schoolDash = D('dash', 'Career dashboard access until it is closed (up to 31 July after Class XII)');
const dash = months => D('dash', months ? 'Career dashboard access, ' + months + ' months' : 'Unlimited career dashboard access');
const ST = {
  assess: 'Assessment completed', report: 'Detailed report released',
  sc: '15-minute counselling session', s1: n => n + '-minute expert session', s2: '60-minute career planning session', f1: 'Handholding follow-up', f2: 'Second handholding follow-up'
};

function mk(key, base, level, price, months, list, stages, dashItem) {
  return { key, ...base, level, price, months, name: base.product + ' · ' + level, deliverables: [...list, dashItem || dash(months)], stages };
}
const S0 = ['assess', 'report'];
export const PLANS = {
  'FB-SCHOOL': mk('FB-SCHOOL', FB, 'School', 0, null, [...fbDiscover, ...schoolSess], [...S0, 'sc'], schoolDash),
  'CC-SCHOOL': mk('CC-SCHOOL', CC, 'School', 0, null, [...ccDiscover, ...schoolSess], [...S0, 'sc'], schoolDash),
  'FB-DISCOVER': mk('FB-DISCOVER', FB, 'Discover', 1999, 6, fbDiscover, S0),
  'FB-EXPLORE': mk('FB-EXPLORE', FB, 'Explore', 3999, 12, [...fbDiscover, ...fbExplore], [...S0, 's1', 'f1']),
  'FB-NAVIGATE': mk('FB-NAVIGATE', FB, 'Navigate', 5999, null, [...fbDiscover, ...fbExplore, ...fbNavigate], [...S0, 's1', 's2', 'f1', 'f2']),
  'CC-DISCOVER': mk('CC-DISCOVER', CC, 'Discover', 1999, 6, ccDiscover, S0),
  'CC-EXPLORE': mk('CC-EXPLORE', CC, 'Explore', 4999, 12, [...ccDiscover, ...ccExplore], [...S0, 's1', 'f1']),
  'CC-NAVIGATE': mk('CC-NAVIGATE', CC, 'Navigate', 7999, null, [...ccDiscover, ...ccExplore, ...ccNavigate], [...S0, 's1', 's2', 'f1', 'f2'])
};
export const planOf = key => PLANS[key] || null;
export const plansForClass = cls => Object.values(PLANS).filter(p => p.level !== 'School' && (!cls || p.classes.includes(cls)));

// Display labels for the journey tracker; the interpretation session length depends on the product.
export function stageLabel(plan, k) {
  if (k === 's1') return (plan.band === '810' ? '45' : '60') + '-minute expert interpretation session';
  const v = ST[k]; return typeof v === 'function' ? v() : v;
}
// What the student/staff see: the plan with its stages and the status of each ('done' | 'scheduled' | 'pending'), given the report status and the counsellor's marks.
export function journey(plan, detailedStatus, marks) {
  const m = marks || {};
  const items = plan.stages.map(k => {
    let status = 'pending', at = null, slot = null;
    if (k === 'assess') status = ['submitted', 'approved'].includes(detailedStatus) ? 'done' : 'pending';
    else if (k === 'report') status = detailedStatus === 'approved' ? 'done' : 'pending';
    else if (m[k] && ['scheduled', 'done'].includes(m[k].status)) { status = m[k].status; at = m[k].at || null; slot = m[k].slot || null; }
    return { key: k, label: stageLabel(plan, k), status, at, slot, resched: (m[k] && m[k].resched) || 0, manual: !['assess', 'report'].includes(k) };
  });
  // after an upgrade the earlier school session stays in the student's history
  if (!plan.stages.includes('sc') && m.sc && ['scheduled', 'done'].includes(m.sc.status)) items.splice(2, 0, { key: 'sc', label: 'School counselling session (15 minutes)', status: m.sc.status, at: m.sc.at || null, slot: m.sc.slot || null, resched: m.sc.resched || 0, manual: false, legacy: true });
  return items;
}
export function deliverables(plan, detailedStatus, marks) {
  const m = marks || {}, j = Object.fromEntries(journey(plan, detailedStatus, marks).map(x => [x.key, x]));
  return plan.deliverables.map((d, i) => {
    const own = m['x' + i];   // the counsellor's own mark on this deliverable wins over the stage it hangs from
    if (own && ['scheduled', 'done'].includes(own.status)) return { i, text: d.t, status: own.status, at: own.at || null, own: true };
    if (d.at === 'dash') return { i, text: d.t, status: detailedStatus === 'approved' ? 'done' : 'pending', at: null, own: false };
    const s = j[d.at]; return { i, text: d.t, status: s ? s.status : 'pending', at: s && s.status !== 'pending' ? s.at : null, own: false };
  });
}
export const validUntil = (plan, fromDate) => {
  if (!plan.months || !fromDate) return null;
  const d = new Date(fromDate); d.setMonth(d.getMonth() + plan.months); return d.toISOString().slice(0, 10);
};

// Time slots a counsellor can confirm for a session, and how many times a student may reschedule one confirmed session.
export const SESSION_SLOTS = ['9:00 am - 10:00 am', '10:00 am - 11:00 am', '11:00 am - 12:00 noon', '12:00 noon - 1:00 pm', '2:00 pm - 3:00 pm', '3:00 pm - 4:00 pm', '4:00 pm - 5:00 pm', '5:00 pm - 6:00 pm', '6:00 pm - 7:00 pm', '7:00 pm - 8:00 pm'];
export const MAX_RESCHEDULES = 2;
// A school-programme student gets one 15-minute slot, which can be changed once; paid plans keep the usual two changes per session.
export const maxResched = plan => (plan && plan.level === 'School' ? 1 : MAX_RESCHEDULES);

// Plans only go up: School -> Explore or Navigate (Discover adds nothing to a School plan), Discover -> Explore or Navigate, Explore -> Navigate.
export const LEVEL_RANK = { School: 0, Discover: 1, Explore: 2, Navigate: 3 };
export const isSchoolPlan = plan => !!plan && plan.level === 'School';
export const upgradeTargets = plan => !plan ? [] : Object.values(PLANS).filter(p => p.band === plan.band && LEVEL_RANK[p.level] > Math.max(LEVEL_RANK[plan.level], 1));
export const schoolPlanKey = band => (band === '810' ? 'FB-SCHOOL' : 'CC-SCHOOL');
// Prices can be edited in the Accounts tab; the saved values replace the defaults above.
export function applyPriceOverrides(rows) { for (const r of rows || []) if (PLANS[r.plan_key] && Number.isFinite(Number(r.price)) && PLANS[r.plan_key].level !== 'School') PLANS[r.plan_key].price = Number(r.price); }
export const priceDefaults = { 'FB-DISCOVER': 1999, 'FB-EXPLORE': 3999, 'FB-NAVIGATE': 5999, 'CC-DISCOVER': 1999, 'CC-EXPLORE': 4999, 'CC-NAVIGATE': 7999 };
