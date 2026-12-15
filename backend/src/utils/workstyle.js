// NavaSetu Working Style: four scales worked out from the Big Five personality answers, sharpened by optional forced-choice style questions.
// Not the MBTI instrument. Scale value 0-100: 0 = left pole, 100 = right pole.
export const AXES = [
  { k: 'E', lo: 'Reflective', hi: 'Outgoing', loTxt: 'You recharge alone and think before you speak. Groups are fine in small doses.', hiTxt: 'You gain energy from people and talk ideas out loud. Long stretches alone can drain you.' },
  { k: 'N', lo: 'Practical', hi: 'Imaginative', loTxt: 'You trust what is proven and concrete, and like clear steps and real examples.', hiTxt: 'You like ideas, patterns and "what if". Plain routine tasks lose you quickly.' },
  { k: 'T', lo: 'Logic-first', hi: 'People-first', loTxt: 'You weigh facts and fairness first. You still care how a decision lands on people.', hiTxt: 'You think first about how people will feel and what is kind, then check the facts.' },
  { k: 'J', lo: 'Planned', hi: 'Flexible', loTxt: 'You like a schedule and finished work. Last-minute changes cost you energy.', hiTxt: 'You like to keep options open and adapt as you go. Rigid schedules feel heavy.' }
];
// Four-pole name table: index = bits (E hi,N hi,T hi,J hi)
const NAMES = {
  '0000': 'The Steady Craftsman', '0001': 'The Quiet Tinkerer', '0010': 'The Caring Guardian', '0011': 'The Gentle Helper',
  '0100': 'The Quiet Architect', '0101': 'The Curious Thinker', '0110': 'The Thoughtful Guide', '0111': 'The Dreamy Seeker',
  '1000': 'The Organiser', '1001': 'The Doer', '1010': 'The Dependable Host', '1011': 'The Lively Friend',
  '1100': 'The Bold Planner', '1101': 'The Idea Spark', '1110': 'The Inspiring Leader', '1111': 'The Free Spirit' };
const POLE = {
  E: [{ s: 'Deep focus and careful thinking', w: 'Doing everything alone', st: 'Long quiet blocks, then a short discussion', se: 'Small teams, few interruptions' },
      { s: 'Easy at starting conversations and leading groups', w: 'Talking before thinking it through', st: 'Study with a partner and explain aloud', se: 'Active, people-facing work' }],
  N: [{ s: 'Step-by-step accuracy and real-world sense', w: 'Resisting new methods', st: 'Worked examples and practice sets', se: 'Clear tasks with visible results' },
      { s: 'Seeing how the pieces connect and new angles', w: 'Starting more than you finish', st: 'Mind maps, big picture first, then detail', se: 'Work that keeps changing and needs ideas' }],
  T: [{ s: 'Fair, clear and objective decisions', w: 'Sounding blunt without meaning to', st: 'Reasons and proofs, not just rules', se: 'Analysis, systems and problem solving' }
     ,{ s: 'Understanding people and building trust', w: 'Avoiding hard but needed decisions', st: 'Link topics to people and real stories', se: 'Teaching, helping and team roles' }],
  J: [{ s: 'Following through on a plan', w: 'Waiting for a perfect plan', st: 'A written weekly plan with targets', se: 'Clear goals, deadlines and structure' },
      { s: 'Adapting quickly when things change', w: 'Leaving work to the last minute', st: 'Short bursts and variety, with a few fixed checkpoints', se: 'Varied work with room to choose how' }]
};
// What each career path likes, per scale (-1 left pole ... +1 right pole; 0 = no preference). Order: E, N, T, J.
export const PATH_STYLE = {
  swe: [-.5, .3, -.7, -.4], cyb: [-.5, 0, -.7, -.6], ds: [-.6, .4, -.8, -.4], mech: [-.3, -.3, -.7, -.4], elec: [-.4, -.2, -.8, -.5], civil: [-.1, -.3, -.5, -.6],
  archi: [-.2, .7, -.3, -.3], doc: [0, -.2, .3, -.7], allied: [.1, -.3, .7, -.4], dent: [-.1, -.4, .2, -.6], bio: [-.6, .3, -.7, -.4], psy: [-.1, .4, .7, 0],
  social: [.3, 0, .9, 0], teach: [.5, .1, .7, -.3], law: [.4, .2, -.4, -.5], civils: [.2, 0, -.2, -.7], defence: [.2, -.3, -.2, -.7], police: [.3, -.4, -.2, -.5],
  ca: [-.5, -.4, -.8, -.8], bank: [-.1, -.3, -.7, -.7], mgmt: [.7, .4, -.2, 0], hr: [.6, 0, .9, -.2], mark: [.6, .6, .2, .3], journ: [.5, .4, .2, .5],
  film: [.4, .8, .3, .7], design: [-.1, .8, .1, .4], hotel: [.7, -.2, .8, -.1], aviation: [.1, -.3, -.4, -.7], sport: [.5, -.3, .1, -.2], agri: [0, -.2, -.3, -.3],
  econ: [-.4, .4, -.7, -.4], aero: [-.4, .3, -.8, -.6], chemeng: [-.4, 0, -.8, -.6], biomed: [-.4, .4, -.5, -.5], hospadmin: [.3, -.2, .3, -.7], pharm: [-.4, -.4, -.3, -.8],
  puresci: [-.7, .5, -.8, -.2], merchant: [0, -.5, -.4, -.7], nursing: [.2, -.4, .9, -.6], ayush: [0, -.2, .6, -.5], vet: [-.1, -.2, .5, -.4], forensic: [-.5, .2, -.6, -.7],
  cs: [-.4, -.3, -.6, -.8], lang: [-.2, .5, .2, .2], heritage: [-.5, .5, .1, -.1]
};

// Plain-language explanation for each scale: [left lean, balanced, right lean]. Each has what it means, a day-to-day example and a tip.
const TXT = {
  E: [
    { m: 'You gain energy from quiet time and think carefully before you speak. You usually prefer a few close friends to a big crowd, and you do your best thinking alone or in a calm place. Being quiet does not mean being shy or less capable; it is simply how your mind recharges.',
      e: 'For example: after a full school day with sports and friends, you want some time alone in your room. You raise your hand only when you are sure of the answer, and a group project feels easier if you can first think on your own. A noisy lunch table tires you sooner than it tires others.',
      t: 'Study in a quiet spot, then try one small step each week: ask one question in class or share one idea with a friend, so your good thoughts get heard.' },
    { m: 'You are comfortable both with people and on your own. You can enjoy a party and also a quiet afternoon, and you adjust to what the situation needs.',
      e: 'For example: you enjoy a group project but like to finish your own part alone first. You chat freely with friends you know and take a little time to warm up to new classmates.',
      t: 'Notice which one helps you more before an exam, a study group or time alone, and use that on busy weeks.' },
    { m: 'You gain energy from being with people and often work out your thinking by talking it aloud. You start conversations easily and enjoy being part of a team. Long stretches alone can feel slow or tiring.',
      e: 'For example: you like studying with friends, volunteer for the class event or speak up in discussions, and feel restless when you must sit quietly for a long time.',
      t: 'Use your energy for team roles, but practise quiet focused study blocks of 30 minutes with the phone away, because exams are written alone.' }],
  N: [
    { m: 'You trust what is proven and concrete. You like clear steps, real examples and facts you can check, and you notice details that others miss. You learn well by doing and by seeing how something works.',
      e: 'For example: in maths you like to see a solved example first, in science you enjoy experiments with clear steps, and you read the instructions before you build or cook something.',
      t: 'When a topic feels vague, ask for or find a worked example. Also try one "what if?" question a week in any subject, so new ideas become easier for you.' },
    { m: 'You mix practical sense with imagination. You can follow a method, and you can also try a new way when the method does not work.',
      e: 'For example: you follow a recipe the first time and change it the next time. You like a clear question but enjoy finding your own way to solve it.',
      t: 'Pick the approach that suits the task: proven methods for exams, imagination for projects.' },
    { m: 'You like ideas, patterns and possibilities. You ask "what if?" and connect things that others do not link. Repeated routine tasks tire you quickly, while open problems excite you.',
      e: 'For example: you suggest a different theme for the class project, get bored by the fifth practice sheet of the same sums, and enjoy imagining how a gadget could work better.',
      t: 'Finish what you start by splitting a big idea into three small steps with dates. Revise the basics too, as exams reward accuracy as well as ideas.' }],
  T: [
    { m: 'When you decide, you first ask what is logical and fair. You like clear reasons and you stay calm in an argument. You do care about people; you simply look at the facts first.',
      e: 'For example: when two friends fight, you ask what actually happened before taking sides. You expect marks and rules to apply equally to everyone, and you may say "that does not make sense" without meaning to hurt.',
      t: 'Before giving feedback, add one kind line, such as "I like this part, but...". Friends hear the facts better when they feel respected.' },
    { m: 'You balance facts and feelings. You consider what is fair and also how people will feel, and you can lean either way depending on the situation.',
      e: 'For example: you point out a mistake in a friend\'s work but do it gently. You can make a hard choice, such as leaving a team, after thinking about both sides.',
      t: 'When stuck, write one line for "what the facts say" and one for "who will be affected". The best choice often shows up.' },
    { m: 'When you decide, you first think about how people will feel and what is kind. You notice moods, build trust easily and want everyone to be included. You may find it hard to say no or to give a hard message.',
      e: 'For example: you notice the classmate sitting alone, choose a plan that keeps the group happy even if it is not the quickest, and feel bad when a friend is upset with you.',
      t: 'Practise one polite "no" or one honest opinion this week. Being kind and being clear can go together, and it protects your own time.' }],
  J: [
    { m: 'You like order, plans and finished work. You feel better when the week is mapped out and tasks are done well before the deadline. Sudden changes can feel stressful.',
      e: 'For example: you write homework in a diary, pack your bag the night before, and feel uneasy when a test is announced suddenly.',
      t: 'Keep a small buffer in your plan for surprises, and start before everything is perfect. A "good enough" first draft beats waiting.' },
    { m: 'You can plan when needed and also go with the flow. You are neither strict about schedules nor careless about them.',
      e: 'For example: you make a study plan before exams but are fine changing it when a friend needs help or a trip comes up.',
      t: 'Fix only the two or three things that must happen each day, and leave the rest flexible.' },
    { m: 'You like to keep your options open and adapt as things change. You work well in new and changing situations, but rigid timetables feel heavy and tasks may be left until the end.',
      e: 'For example: you do your best work close to the deadline, enjoy changing plans on a trip, and find a strict timetable boring after a few days.',
      t: 'Set small mid-way checkpoints, such as one-third done by Wednesday, and ask a friend or parent to check in. You keep your flexibility without last-minute stress.' }]
};
const band = v => (v < 40 ? 0 : v <= 60 ? 1 : 2);
const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
// pers: Big Five 0-100 {O,C,E,A,S}. style: optional {E,N,T,J} 0-100 from forced-choice items (already oriented so 100 = right pole).
// Big Five maps loosely onto the scales, so where the style questions exist they carry most of the weight; without them Agreeableness
// is pulled towards the middle because it is only a rough guide to People-first thinking.
export function compute(pers, style) {
  const base = { E: pers.E, N: pers.O, T: 50 + (pers.A - 50) * 0.7, J: 100 - pers.C };
  const v = {}; for (const a of AXES) v[a.k] = clamp(style && style[a.k] != null ? 0.65 * style[a.k] + 0.35 * base[a.k] : base[a.k]);
  const pole = a => v[a.k] >= 50 ? 1 : 0, bits = AXES.map(pole).join('');
  const axes = AXES.map(a => ({ k: a.k, lo: a.lo, hi: a.hi, v: v[a.k], lean: v[a.k] >= 50 ? a.hi : a.lo, txt: v[a.k] >= 50 ? a.hiTxt : a.loTxt, strength: Math.abs(v[a.k] - 50) < 10 ? 'slight' : Math.abs(v[a.k] - 50) < 25 ? 'moderate' : 'clear', band: band(v[a.k]), meaning: TXT[a.k][band(v[a.k])].m, eg: TXT[a.k][band(v[a.k])].e, tip: TXT[a.k][band(v[a.k])].t }));
  const pick = f => AXES.map(a => POLE[a.k][pole(a)][f]);
  return { name: NAMES[bits], bits, axes, v, pills: axes.map(a => a.lean), strengths: pick('s'), watch: pick('w'), study: pick('st'), settings: pick('se'), styleItems: !!style };
}
// Career fit 0-100 for one path (50 = neutral). Only scales where the path has a preference count; a slight lean counts less.
export function fit(ws, pathId) {
  const pref = PATH_STYLE[pathId]; if (!pref || !ws) return 50;
  let n = 0, w = 0;
  AXES.forEach((a, i) => { const p = pref[i]; if (!p) return; const lean = (ws.v[a.k] - 50) / 50, wt = Math.abs(p); n += wt * (1 - Math.min(2, Math.abs(lean - p)) / 2); w += wt; });
  return w ? Math.round(n / w * 100) : 50;
}
