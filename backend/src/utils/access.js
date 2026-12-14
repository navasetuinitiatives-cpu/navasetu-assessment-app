// Who can open the dashboard, and until when.
//  - School students: until 31 July of the year they finish Class XII (worked out from the class they registered in).
//  - Paid students: Discover 6 months, Explore 12 months, Navigate no end. The clock starts at the first paid counselling session,
//    or 30 days after the paid plan was activated if no session has been booked by then.
//  - A school student who upgraded is never locked before the school date. Staff can close or extend access for any student.
//  - After the last open day the dashboard is "on hold" (locked) for 2 months; after that the login is revoked and the answers are deleted.
const ROMAN = { VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };
export const HOLD_MONTHS = 2, FALLBACK_DAYS = 30;
const D = v => { if (!v) return null; const d = v instanceof Date ? v : new Date(String(v).length === 10 ? v + 'T00:00:00Z' : v); return isNaN(d) ? null : d; };
export const ymd = d => (d ? d.toISOString().slice(0, 10) : null);
export const addDays = (d, n) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; };
export const addMonths = (d, n) => { const x = new Date(d), day = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n); const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate(); x.setUTCDate(Math.min(day, last)); return x; };

// 31 July of the year the student completes Class XII. The school year runs April to March.
export function schoolEnd(classLabel, registeredAt) {
  const cls = ROMAN[String(classLabel || '').split('-')[0].toUpperCase()], r = D(registeredAt);
  if (!cls || !r) return null;
  const session = r.getUTCMonth() >= 3 ? r.getUTCFullYear() : r.getUTCFullYear() - 1;
  return new Date(Date.UTC(session + (12 - cls) + 1, 6, 31));
}
const PAID_STAGES = ['s1', 's2', 'f1', 'f2'];
export function paidStart(detailed, marks) {
  const ds = PAID_STAGES.map(k => marks && marks[k] && ['scheduled', 'done'].includes(marks[k].status) && marks[k].at).filter(Boolean).sort();
  if (ds.length) return D(ds[0]);
  const act = D(detailed && (detailed.plan_activated_at || detailed.created_at));
  return act ? addDays(act, FALLBACK_DAYS) : null;
}
// -> { state: 'open'|'locked'|'revoked', lastOpen, lockedFrom, revokeOn, daysLeft, category, schoolEnd, paidEnd, unlimited, manual }
export function accessState({ lead, detailed, plan, now }) {
  const today = D(ymd(D(now) || new Date())), marks = (detailed && detailed.stages) || {};
  const isSchool = !!(lead && lead.school_id), paid = !!(plan && plan.level !== 'School');
  const sEnd = isSchool ? schoolEnd(lead.reg_class || lead.class_label, lead.created_at) : null;
  const unlimited = !!(plan && plan.level === 'Navigate');
  let pEnd = null; const ps = paid && plan.months ? paidStart(detailed, marks) : null;
  if (ps) pEnd = addMonths(ps, plan.months);
  let lastOpen = null;
  if (!unlimited) { const c = [pEnd, sEnd].filter(Boolean).sort((a, b) => b - a); lastOpen = c[0] || null; }
  const until = D(lead && lead.access_until); if (until) lastOpen = until;
  let lockedFrom = lastOpen ? addDays(lastOpen, 1) : null;
  const closed = D(lead && lead.access_closed_at); const manual = !!closed && !until;
  if (manual) { lockedFrom = D(ymd(closed)); lastOpen = addDays(lockedFrom, -1); }
  const revokeOn = lockedFrom ? addMonths(lockedFrom, HOLD_MONTHS) : null;
  let state = 'open';
  if (lockedFrom && today >= lockedFrom) state = revokeOn && today >= revokeOn ? 'revoked' : 'locked';
  const daysLeft = lastOpen ? Math.round((lastOpen - today) / 864e5) : null;
  return { state, lastOpen: ymd(lastOpen), lockedFrom: ymd(lockedFrom), revokeOn: ymd(revokeOn), daysLeft, category: isSchool ? 'school' : 'individual', schoolEnd: ymd(sEnd), paidEnd: ymd(pEnd), unlimited, manual };
}
