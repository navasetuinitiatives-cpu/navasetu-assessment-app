/* NavaSetu Learning Curve - shared content + scoring engine (UMD: browser global `Engine`, Node require).
   Used by BOTH the student app and the server, so scores computed in the browser and on the server are identical. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Engine = factory(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const pct = (v, max) => Math.round((v / max) * 100);
/* ====================== CONTENT ====================== */
const THEMES = {
  R: { name: 'Doer', full: 'Hands-on', d: 'You like real, practical work: tools, machines, the outdoors, fixing and building.', school: 'You are happiest in labs, workshops, sports fields and any task where you can see what you made.', careers: 'engineering, skilled technical work, agriculture, sports, defence services' },
  I: { name: 'Thinker', full: 'Investigative', d: 'You are curious about how and why things work, and you enjoy solving problems that take thought.', school: 'You ask "why?", enjoy science and maths puzzles, and like working things out yourself.', careers: 'research, medicine, computing and data, science, analysis' },
  A: { name: 'Creator', full: 'Artistic', d: 'You like original ideas, self-expression and making things that are beautiful or new.', school: 'You are drawn to art, writing, music, drama, design and anything open-ended.', careers: 'design, media, film, writing, architecture, fashion' },
  S: { name: 'Helper', full: 'Social', d: 'You care about people and feel good when you help, teach or support someone.', school: 'Friends come to you with problems, and you enjoy explaining things and working in groups.', careers: 'teaching, counselling, healthcare, social work, human resources' },
  E: { name: 'Leader', full: 'Enterprising', d: 'You like taking charge, persuading people and turning ideas into action.', school: 'You volunteer to lead, enjoy debates, events and competitions, and like having a goal to chase.', careers: 'business, law, management, marketing, public service' },
  C: { name: 'Organiser', full: 'Conventional', d: 'You like order, clear steps and getting details exactly right.', school: 'You keep neat notes, like a plan, and are careful and dependable with numbers and records.', careers: 'finance, accounting, administration, data work, operations' }
};
const INTEREST = [
  ['R1', 'R', 'Fixing a broken gadget, bicycle or toy until it works again'],
  ['I1', 'I', 'Finding out why something works by trying experiments'],
  ['A1', 'A', 'Drawing, painting or designing things so they look great'],
  ['S1', 'S', 'Helping a classmate understand a lesson they find difficult'],
  ['E1', 'E', 'Leading a team for a school event, club or competition'],
  ['C1', 'C', 'Keeping your notes, files and study schedule neat and organised'],
  ['R2', 'R', 'Building or assembling something with tools, wood or electronics'],
  ['I2', 'I', 'Cracking a tricky puzzle or maths problem that takes a long time'],
  ['A2', 'A', 'Writing stories or scripts, or making videos and music'],
  ['S2', 'S', 'Listening to a friend who is upset and helping them feel better'],
  ['E2', 'E', 'Convincing people to try your idea, or selling something at a fair'],
  ['C2', 'C', 'Working with numbers and tables, checking that everything adds up'],
  ['R3', 'R', 'Spending a day outdoors: trekking, gardening or working with animals'],
  ['I3', 'I', 'Watching or reading about space, nature or science and asking "how does this happen?"'],
  ['A3', 'A', 'Coming up with unusual new ideas for a project or school function'],
  ['S3', 'S', 'Volunteering for a cause, such as a clean-up drive or teaching younger children'],
  ['E3', 'E', 'Starting a small project or business and managing it'],
  ['C3', 'C', 'Following clear steps and rules to finish a task accurately']
];
const MOTIV = [
  ['creativity', 'Creating or inventing something new'],
  ['helping', "Making a real difference to people's lives"],
  ['independence', 'Deciding how and when I do my work'],
  ['stability', 'A steady income and a predictable routine'],
  ['challenge', 'Fast-moving work with new challenges and a bit of adventure']
];
const MOTIV_TXT = {
  creativity: ['Creativity', 'You want room to create and invent. Look for fields where ideas matter more than routine.'],
  helping: ['Helping others', 'You want your work to matter to people. Fields in care, education and public service tend to suit this.'],
  independence: ['Independence', 'You want freedom in how you work. Careers with self-direction, such as research, consulting or running your own venture, may suit you.'],
  stability: ['Stability', 'You value security and routine. Structured careers with clear growth paths may feel comfortable.'],
  challenge: ['Challenge and excitement', 'You enjoy pace and new problems. Careers with variety, travel or high responsibility may keep you engaged.']
};
const LEARN = [
  ['L1', 'When you learn something new in class, what helps you most?', [['V', 'Diagrams, charts and mind maps'], ['A', 'Listening to the teacher and discussing it'], ['R', 'Reading the textbook and making written notes'], ['K', 'Trying an experiment or example myself']]],
  ['L2', 'Before an exam, you prefer to…', [['V', 'Colour-code notes and draw flowcharts'], ['A', 'Explain it aloud to someone'], ['R', 'Rewrite notes and make summaries'], ['K', 'Solve practice problems or build a model']]],
  ['L3', 'To reach a new place, you would…', [['V', 'Look at a map'], ['A', 'Ask someone for directions'], ['R', 'Read written directions'], ['K', 'Start walking and figure it out on the way']]],
  ['L4', 'When you get a new gadget, you…', [['V', 'Follow the pictures in the guide'], ['A', 'Ask someone to show you'], ['R', 'Read the instruction manual'], ['K', 'Start pressing buttons and exploring']]]
];
const LEARN_TXT = {
  V: ['Visual', 'You learn best when you can see the idea.', ['Turn chapters into mind maps and flowcharts', 'Use colours and diagrams in notes', 'Watch animations or videos for hard topics']],
  A: ['Listening and talking', 'You learn best when you hear and discuss ideas.', ['Explain each topic aloud as if teaching', 'Study with a partner or in a small group', 'Use audio lessons and record your own summaries']],
  R: ['Reading and writing', 'You learn best through words on the page.', ['Rewrite notes in your own words', 'Make lists, definitions and short summaries', 'Read an extra book or article on each topic']],
  K: ['Hands-on', 'You learn best by doing and testing.', ['Solve many practice problems', 'Build models or run small experiments', 'Take short active breaks while studying']]
};
const STRENGTH = [
  ['num', 'Numerical', 'Working with numbers, percentages and calculations'],
  ['log', 'Logical', 'Spotting patterns and reasoning step by step'],
  ['ver', 'Verbal', 'Explaining ideas clearly in speech and writing'],
  ['spa', 'Spatial', 'Picturing shapes, maps and how parts fit together'],
  ['peo', 'People skills', 'Understanding people and working in a team'],
  ['org', 'Planning', 'Planning your time and finishing what you start']
];
// Eight quick checks, two per skill (individual students only; optional for the server). They anchor the self-rated strengths in real performance.
// Ids: the first four are unchanged (stored answers stay valid); the second check per skill ends in "2". Every key was verified by calculation.
const OBJ = [
  ['num', 'A shop gives 20% off a bag marked Rs 500. What do you pay?', ['Rs 380', 'Rs 400', 'Rs 420', 'Rs 450'], 1],
  ['num2', 'A book costs Rs 250. Its price goes up by 10%. What is the new price?', ['Rs 255', 'Rs 260', 'Rs 275', 'Rs 350'], 2],
  ['log', 'Find the next number: 3, 6, 11, 18, 27, \u2026', ['36', '38', '40', '42'], 1],
  ['log2', 'Find the next number: 1, 4, 9, 16, 25, \u2026', ['30', '34', '36', '49'], 2],
  ['ver', 'Choose the word closest in meaning to "RELUCTANT".', ['Unwilling', 'Eager', 'Tired', 'Careless'], 0],
  ['ver2', 'Choose the word opposite in meaning to "GENEROUS".', ['Kind', 'Stingy', 'Wealthy', 'Careful'], 1],
  ['spa', 'A square paper is folded in half once and one hole is punched through the middle of the folded paper. How many holes show when it is opened?', ['1', '2', '3', '4'], 1],
  ['spa2', 'You are facing east. You turn left, and then turn left again. Which way are you facing now?', ['North', 'South', 'East', 'West'], 3]
];
const objSkill = id => id.replace(/2$/, '');
// School subjects the student rates for comfort (Class VIII-X: general subjects; Class XI-XII: the chosen combination)
const SUBJ = {
  '810': [['math', 'Mathematics'], ['sci', 'Science'], ['soc', 'Social Science'], ['eng', 'English'], ['lang', 'Hindi or another language'], ['comp', 'Computers'], ['art', 'Art, craft and music'], ['pe', 'Physical education']],
  PCM: [['phy', 'Physics'], ['chem', 'Chemistry'], ['math', 'Mathematics'], ['eng', 'English'], ['comp', 'Computer Science or IP']],
  PCB: [['phy', 'Physics'], ['chem', 'Chemistry'], ['bio', 'Biology'], ['eng', 'English']],
  PCMB: [['phy', 'Physics'], ['chem', 'Chemistry'], ['math', 'Mathematics'], ['bio', 'Biology'], ['eng', 'English']],
  COMM: [['acc', 'Accountancy'], ['bst', 'Business Studies'], ['eco', 'Economics'], ['math', 'Mathematics'], ['eng', 'English']],
  COM: [['acc', 'Accountancy'], ['bst', 'Business Studies'], ['eco', 'Economics'], ['eng', 'English'], ['comp', 'Informatics Practices or Computer Science']],
  ARTS: [['his', 'History'], ['pol', 'Political Science'], ['geo', 'Geography'], ['psy', 'Psychology or Sociology'], ['eng', 'English']]
};
const OPT = {
  int: [['Love it', 3], ['Like it', 2], ['Not really', 1], ['No way', 0]],
  imp: [['Very important', 3], ['Important', 2], ['A little', 1], ['Not important', 0]],
  comf: [['Very comfortable', 3], ['Comfortable', 2], ['Still building', 1], ['Find it hard', 0]],
  cur: [['Very curious', 3], ['Curious', 2], ['Not sure', 1], ['Not for me', 0]]
};

// Career areas. themes = weights over interest themes; str = strengths that help; need = subject requirement (Class 11-12 only).
const AREAS = [
  { id: 'eng', name: 'Engineering & Technology', themes: { I: .5, R: .5 }, str: ['log', 'num', 'spa'], need: 'PCM', grp: 'PCM',
    fq: 'Engineering: designing machines, structures, circuits or vehicles', careers: 'Mechanical, civil, electrical or electronics engineer; robotics; aerospace',
    subj: 'Usually needs Physics, Chemistry and Maths in Class 12, with engineering entrance exams.', try: 'Build a small circuit or model, or join a robotics or tinkering club.' },
  { id: 'comp', name: 'Computing, AI & Data', themes: { I: .6, C: .4 }, str: ['log', 'num'], need: 'M', grp: 'PCM',
    fq: 'Computing: coding, apps, AI, data or cybersecurity', careers: 'Software developer, data scientist, AI/ML engineer, cybersecurity analyst',
    subj: 'Maths in Class 12 keeps the widest set of routes open (engineering, BSc, BCA and others).', try: 'Take a free beginner coding course and build one tiny project.' },
  { id: 'arch', name: 'Architecture & Built Environment', themes: { A: .5, R: .5 }, str: ['spa', 'num'], need: 'PCM', grp: 'PCM',
    fq: 'Architecture: designing buildings, spaces and cities', careers: 'Architect, urban planner, interior or landscape designer, construction manager',
    subj: 'Architecture degrees need Physics, Chemistry and Maths in Class 12 and an aptitude test such as NATA or JEE Main Paper 2.', try: 'Sketch your classroom or street from memory, then measure and compare.' },
  { id: 'health', name: 'Health & Medicine', themes: { S: .5, I: .5 }, str: ['peo', 'log'], need: 'PCB', grp: 'PCB',
    fq: 'Health and medicine: doctors, therapists, pharmacists, nutrition experts', careers: 'Doctor, dentist, physiotherapist, pharmacist, nutritionist, public-health specialist',
    subj: 'Medicine and most allied-health degrees usually need Biology in Class 12 (NEET for MBBS and BDS).', try: 'Ask a doctor or pharmacist you know about a typical day, and read about one health career.' },
  { id: 'life', name: 'Life Sciences & Research', themes: { I: .7, R: .3 }, str: ['log', 'ver'], need: 'PCMorB', grp: 'PCB',
    fq: 'Science research: labs, biotechnology, forensics, environment', careers: 'Biotechnologist, microbiologist, forensic scientist, environmental scientist, researcher',
    subj: 'Open to Science students with Maths or Biology; research paths run through BSc and integrated MSc programmes.', try: 'Pick one science question and design a small home experiment to test it.' },
  { id: 'agri', name: 'Agriculture & Environment', themes: { R: .6, I: .4 }, str: ['log', 'org'], need: 'PCMorB', grp: 'PCB',
    fq: 'Agriculture and food: farming technology, forestry, food science', careers: 'Agricultural scientist, food technologist, forestry officer, environment consultant, agritech entrepreneur',
    subj: 'Agriculture degrees usually take PCM or PCB (ICAR and state tests).', try: 'Visit a farm, nursery or food unit, or start a small kitchen-garden project.' },
  { id: 'design', name: 'Design & Creative Arts', themes: { A: .8, R: .2 }, str: ['spa', 'ver'], need: 'ANY', grp: 'ANY',
    fq: 'Design and arts: graphics, animation, fashion, product or film design', careers: 'UX or product designer, animator, graphic or fashion designer, filmmaker, artist',
    subj: 'Open from any stream. Design colleges mostly admit through their own aptitude tests, so drawing skills and a portfolio matter.', try: 'Start a sketchbook, or design the poster for a school event.' },
  { id: 'media', name: 'Media & Communication', themes: { A: .5, E: .3, S: .2 }, str: ['ver', 'peo'], need: 'ANY', grp: 'ARTS',
    fq: 'Media: journalism, content creation, advertising, film', careers: 'Journalist, content creator, PR professional, film and TV, advertising, podcaster',
    subj: 'Open from any stream; mass-communication courses start after Class 12.', try: 'Start a school newsletter or record a short podcast on something you care about.' },
  { id: 'biz', name: 'Business & Management', themes: { E: .6, C: .2, S: .2 }, str: ['peo', 'org'], need: 'ANY', grp: 'COM',
    fq: 'Business: starting or managing companies, marketing, consulting', careers: 'Entrepreneur, marketing manager, consultant, HR professional, operations manager',
    subj: 'Open from any stream; routes include BBA, BMS and integrated management programmes, and later an MBA.', try: 'Run a small stall or fundraiser and track your costs and profit.' },
  { id: 'fin', name: 'Finance & Accounting', themes: { C: .6, E: .2, I: .2 }, str: ['num', 'org'], need: 'ANY', grp: 'COM',
    fq: 'Finance: accounting, banking, investing, economics', careers: 'Chartered accountant, investment analyst, banker, actuary, company secretary',
    subj: 'Open from any stream (Commerce with Maths is the common route); CA, CS and CMA have their own entry routes.', try: 'Track a month of your own spending and make a simple budget.' },
  { id: 'law', name: 'Law & Public Policy', themes: { E: .4, I: .3, S: .3 }, str: ['ver', 'log'], need: 'ANY', grp: 'ARTS',
    fq: 'Law and policy: courts, legal advice, public policy', careers: 'Lawyer, judge, legal adviser, policy analyst',
    subj: 'Open from any stream; five-year integrated law programmes admit through CLAT and similar tests.', try: 'Join a debate or mock-court event and follow one court judgment closely.' },
  { id: 'civil', name: 'Civil Services & Government', themes: { E: .4, C: .3, S: .3 }, str: ['ver', 'org'], need: 'ANY', grp: 'ARTS',
    fq: 'Civil services and government jobs', careers: 'IAS, IPS or IFS officer, state services, public-sector roles, banking and railway services',
    subj: 'Open from any stream; most services need a graduate degree in any subject plus steady preparation.', try: 'Read one national newspaper editorial a day for two weeks and note what you learn.' },
  { id: 'teach', name: 'Teaching & Education', themes: { S: .6, C: .2, I: .2 }, str: ['ver', 'peo'], need: 'ANY', grp: 'ARTS',
    fq: 'Teaching, training and educational research', careers: 'School teacher, professor, curriculum designer, ed-tech professional, academic researcher',
    subj: 'Open from any stream; school teaching needs a degree plus a teacher-education qualification.', try: 'Teach a younger student one topic and ask them for honest feedback.' },
  { id: 'counsel', name: 'Counselling & Social Services', themes: { S: .8, I: .2 }, str: ['peo', 'ver'], need: 'ANY', grp: 'ARTS',
    fq: 'Counselling, psychology and social work', careers: 'Psychologist, counsellor, social worker, NGO leader, wellbeing professional',
    subj: 'Open from any stream; psychology starts at graduation and practising roles usually need further study.', try: 'Practise listening: hear a friend out for five minutes without giving advice.' },
  { id: 'defence', name: 'Defence & Public Safety', themes: { R: .4, E: .3, S: .3 }, str: ['peo', 'org'], need: 'ANY', grp: 'ANY',
    fq: 'The defence forces, police and public safety', careers: 'Armed forces officer, police and paramilitary services, disaster management, security services',
    subj: 'Officer entry is open after Class 12 (NDA, and the Army Technical Entry Scheme for Physics, Chemistry and Maths students) and again after graduation (CDS, AFCAT, Technical Graduate Course, and the JAG entry after law). The Air Force and Navy wings of NDA need Physics and Maths; the Army wing accepts any stream.', try: 'Talk to a serving or retired officer, and build a regular fitness routine.' },
  { id: 'sports', name: 'Sports & Fitness', themes: { R: .6, S: .4 }, str: ['org', 'peo'], need: 'ANY', grp: 'ANY',
    fq: 'Sports, fitness and coaching', careers: 'Athlete, coach, sports scientist, sports manager, fitness trainer',
    subj: 'Open from any stream; sports science, physical education and sports management degrees exist alongside competitive sport.', try: 'Set a four-week fitness or skill goal and log your progress.' },
  { id: 'hosp', name: 'Hospitality & Tourism', themes: { S: .4, E: .4, A: .2 }, str: ['peo', 'org'], need: 'ANY', grp: 'ANY',
    fq: 'Hospitality, travel and events', careers: 'Hotel manager, chef, event manager, travel entrepreneur, airline and cruise services',
    subj: 'Open from any stream; hotel-management degrees admit through entrance tests.', try: 'Plan a family trip or a school event end to end, with a budget.' }
];

// What each area is really like, what it demands, a common myth, the subjects that matter, and whether it is judged on a portfolio (cap).
// sj = subject ids (see SUBJ) that bear on the area. cap:'a' = a drawing/portfolio test decides entry, so the snapshot cannot call it a strong fit on its own.
const AREA_X = {
  eng: { sj: ['math', 'phy', 'sci'], what: 'Using maths and science to design things that work, from machines and circuits to buildings and vehicles.', open: 'Which branch, which entrance exams, and how much preparation fits your marks.', dem: 'Steady comfort with Maths and Physics for four-plus years, and patience when a problem does not solve the first time.', myth: '"You must be a topper." Steady practice in Maths and problem-solving matters more than a single exam score.' },
  comp: { sj: ['math', 'comp'], what: 'Writing and testing software, working with data, and building AI and security tools.', open: 'Which course and exams suit you, and whether to go deep into data, software or security.', dem: 'Strong logic, patience with debugging, and continuous learning because tools change every few years.', myth: '"Only an IIT leads to a good tech career." Skills, projects and internships count for more after the first job.' },
  arch: { cap: 'a', sj: ['math', 'art', 'phy'], what: 'Designing buildings and spaces, preparing drawings, and working with engineers and builders.', open: 'The entrance includes a drawing test that this snapshot cannot see.', dem: 'A five-year degree, strong drawing and model-making, and long design reviews.', myth: '"Architects only draw." A large part of the work is coordination, regulations and costs.' },
  health: { sj: ['sci', 'bio'], what: 'Doctors, dentists, physiotherapists, pharmacists and nutrition experts caring for people.', open: 'It needs steady comfort with Biology and with long hours around illness.', dem: 'Long study, a very competitive entrance for medicine, and comfort with illness and emergencies.', myth: '"Only MBBS counts." Allied health, pharmacy, nursing, nutrition and public health are respected careers too.' },
  life: { sj: ['sci', 'bio', 'chem'], what: 'Lab and field science: biotechnology, microbiology, forensics and environmental research.', open: 'Which branch of science, and whether you enjoy long, patient experiments.', dem: 'Patience, careful records and several years of study, often to Masters level.', myth: '"Research means no jobs." Biotech, pharma, food, environment and data-driven science all hire graduates.' },
  agri: { sj: ['sci', 'bio'], what: 'Improving crops and food, protecting the environment, and agri-business.', open: 'Which route: science, technology or agri-business.', dem: 'Willingness to do fieldwork and to learn from nature as much as from books.', myth: '"Agriculture means only farming." Food technology, forestry, environment and agritech are growing areas.' },
  design: { cap: 'a', sj: ['art', 'comp'], what: 'Turning ideas into products, clothes, films or apps that people use.', open: 'Colleges select on a portfolio, which this snapshot cannot see.', dem: 'A portfolio, comfort with feedback and design-software skills built over years.', myth: '"Design means only drawing." Product and UX design also need problem-solving and research.' },
  media: { sj: ['eng', 'lang'], what: 'Telling stories through news, content, film, advertising and public relations.', open: 'Which medium, and whether you enjoy deadlines and public feedback.', dem: 'Strong writing or speaking, a thick skin and the habit of publishing regularly.', myth: '"Social media makes it easy." Credible content takes research, editing and consistency.' },
  biz: { sj: ['bst', 'eco', 'math'], what: 'Starting or managing businesses, teams, marketing and operations.', open: 'Which role, and whether you like owning results and risk.', dem: 'Decision-making, comfort with numbers and people, and handling failure and uncertainty.', myth: '"Business needs a rich family." Many founders start small, with skills and a clear idea.' },
  fin: { sj: ['acc', 'eco', 'math'], what: 'Accounts, audit, banking, investing and economics: keeping money in order and advising on it.', open: 'Which route (CA, CS, CMA, banking or finance), because each has its own exams.', dem: 'Accuracy with numbers, patience for long exams and ethics when handling money.', myth: '"Finance means only CA." Banking, investing and policy careers all exist.' },
  law: { sj: ['eng', 'pol', 'soc', 'his'], what: 'Researching cases, drafting documents, arguing and advising on the law.', open: 'Which branch: courts, corporate law or policy.', dem: 'Heavy reading, precise writing and speaking under pressure.', myth: '"Lawyers only argue in court." Most work is drafting, research and advice.' },
  civil: { sj: ['soc', 'pol', 'his', 'geo', 'eng'], what: 'Running departments and districts and carrying out public policy.', open: 'The steady, multi-year preparation, and which services to aim for.', dem: 'Years of preparation, wide reading and the patience to try again.', myth: '"Only toppers get in." Consistent daily preparation matters more than early marks.' },
  teach: { sj: ['eng', 'soc', 'sci'], what: 'Teaching, training and guiding students, or researching how people learn.', open: 'Which level (school or college) and which subject to specialise in.', dem: 'Patience, clear communication and enjoying other people\u2019s progress.', myth: '"Teaching has no growth." Academic leadership, ed-tech and training paths exist.' },
  counsel: { sj: ['psy', 'soc'], what: 'Understanding behaviour, counselling people and supporting wellbeing.', open: 'Which route: psychology, social work or counselling, since licences differ.', dem: 'Years of study and supervised practice, and steadiness when listening to difficult stories.', myth: '"Counsellors just give advice." Good counselling is mostly careful listening and structured methods.' },
  defence: { sj: ['pe', 'phy', 'sci'], what: 'Leading teams and serving in the Army, Navy, Air Force, or in police and security services.', open: 'Which service and entry route, since each has its own tests and fitness standards.', dem: 'Physical fitness, discipline, leadership and willingness to serve far from home.', myth: '"You need a military family." Entry is open to all through competitive exams.' },
  sports: { sj: ['pe'], what: 'Competing, coaching, sports science and sports management.', open: 'Whether to compete, coach or manage, since the routes differ.', dem: 'Daily training, discipline and a back-up plan for injury or a short playing career.', myth: '"Sport has no career after playing." Coaching, sports science and management are growing fields.' },
  hosp: { sj: ['eng', 'geo'], what: 'Running hotels, events and travel services for guests.', open: 'Whether long, guest-facing shifts suit you.', dem: 'Energy for shifts, people skills and calm handling of complaints.', myth: '"It is easy because it is not technical." Operations and revenue management are demanding.' }
};
AREAS.forEach(a => Object.assign(a, AREA_X[a.id]));
// Subject text that depends on the stream: a Class XI-XII child is never shown a route their subjects do not allow.
const DEFENCE_ARMY = 'Officer entry after Class 12 is through the NDA (UPSC) Army wing, which accepts any stream, and again after graduation through CDS and other graduate entries. Fitness and a selection board matter as much as marks.';
function subjFor(a, stream) {
  if (a.id === 'defence' && stream && !['PCM', 'PCMB'].includes(stream)) return DEFENCE_ARMY;
  return a.subj;
}
const AREA = Object.fromEntries(AREAS.map(a => [a.id, a]));

/* ---------- Working style (never shown to the child in the free report; used for scoring and the counsellor panel) ---------- */
// "Which sounds more like you?" Answer 0 = the left statement is very true ... 3 = the right statement is very true.
const STYLE = [
  ['ye1', 'E', 'After a busy day I want some quiet time on my own.', 'After a busy day I want to meet or talk to people.'],
  ['ye2', 'E', 'I think things through before I say them.', 'I work out my thoughts by talking them over.'],
  ['yn1', 'N', 'I like tasks with clear steps and real examples.', 'I like open questions where I can invent my own way.'],
  ['yn2', 'N', 'I trust what has been tried and proven.', 'I get excited by new and untried ideas.'],
  ['yt1', 'T', 'When deciding, I first ask what is logical and fair.', 'When deciding, I first ask how people will feel.'],
  ['yt2', 'T', 'I would rather be right than be liked.', 'I would rather keep people happy than win an argument.'],
  ['yj1', 'J', 'I like to plan my week and stick to it.', 'I like to see how the week goes and adapt.'],
  ['yj2', 'J', 'I feel better when work is finished well before the deadline.', 'I work best with the pressure of a deadline close by.']
];
const WS_AXES = [['E', 'Reflective', 'Outgoing'], ['N', 'Practical', 'Imaginative'], ['T', 'Logic-first', 'People-first'], ['J', 'Planned', 'Flexible']];
const WS_NAMES = {
  '0000': 'The Steady Craftsman', '0001': 'The Quiet Tinkerer', '0010': 'The Caring Guardian', '0011': 'The Gentle Helper',
  '0100': 'The Quiet Architect', '0101': 'The Curious Thinker', '0110': 'The Thoughtful Guide', '0111': 'The Dreamy Seeker',
  '1000': 'The Organiser', '1001': 'The Doer', '1010': 'The Dependable Host', '1011': 'The Lively Friend',
  '1100': 'The Bold Planner', '1101': 'The Idea Spark', '1110': 'The Inspiring Leader', '1111': 'The Free Spirit' };
// What each career area likes on the four scales: -1 = left pole ... +1 = right pole, 0 = no preference. Order E, N, T, J.
const AREA_STYLE = { eng: [-.3, -.1, -.8, -.5], comp: [-.5, .3, -.7, -.4], arch: [-.2, .7, -.3, -.3], health: [.1, -.3, .6, -.6], life: [-.6, .3, -.6, -.4], agri: [0, -.2, -.3, -.3],
  design: [-.1, .8, .1, .4], media: [.5, .5, .2, .5], biz: [.7, .4, -.2, 0], fin: [-.4, -.4, -.7, -.7], law: [.4, .2, -.4, -.5], civil: [.2, 0, -.2, -.7], teach: [.5, .1, .7, -.3],
  counsel: [0, .4, .8, 0], defence: [.2, -.3, -.2, -.7], sports: [.5, -.3, .1, -.2], hosp: [.7, -.2, .8, -.1] };
function wsFromAnswers(A) {
  const v = {}; let any = false;
  for (const [k] of WS_AXES) {
    const xs = STYLE.filter(s => s[1] === k && Number.isInteger(A['y_' + s[0]])).map(s => A['y_' + s[0]]);
    if (xs.length) { v[k] = Math.round(xs.reduce((a, b) => a + b, 0) / xs.length / 3 * 100); any = true; } else v[k] = 50;
  }
  if (!any) return null;
  const bits = WS_AXES.map(([k]) => (v[k] >= 50 ? 1 : 0)).join('');
  return { v, name: WS_NAMES[bits], axes: WS_AXES.map(([k, lo, hi]) => ({ k, lean: v[k] >= 50 ? hi : lo, v: v[k], strength: Math.abs(v[k] - 50) < 10 ? 'slight' : Math.abs(v[k] - 50) < 25 ? 'moderate' : 'clear' })) };
}
function wsFit(ws, id) {
  const pref = AREA_STYLE[id]; if (!ws || !pref) return 50;
  let n = 0, w = 0;
  WS_AXES.forEach(([k], i) => { const p = pref[i]; if (!p) return; const lean = (ws.v[k] - 50) / 50, wt = Math.abs(p); n += wt * (1 - Math.min(2, Math.abs(lean - p)) / 2); w += wt; });
  return w ? Math.round(n / w * 100) : 50;
}

const FIELDS = {
  '810': ['eng', 'health', 'comp', 'biz', 'law', 'design', 'defence', 'teach'],
  PCM: ['eng', 'comp', 'arch', 'defence', 'biz', 'fin', 'design', 'civil'],
  PCB: ['health', 'life', 'agri', 'counsel', 'teach', 'sports', 'defence', 'media'],
  PCMB: ['eng', 'comp', 'health', 'life', 'agri', 'arch', 'defence', 'design'],
  COMM: ['fin', 'biz', 'comp', 'law', 'civil', 'media', 'hosp', 'design'],
  COM: ['fin', 'biz', 'law', 'civil', 'media', 'hosp', 'design', 'teach'],
  ARTS: ['law', 'civil', 'media', 'design', 'counsel', 'teach', 'hosp', 'defence']
};
const STREAMS = [
  ['PCM', 'Science with Maths', 'Physics, Chemistry, Maths (PCM)'], ['PCB', 'Science with Biology', 'Physics, Chemistry, Biology (PCB)'],
  ['PCMB', 'Science with Maths and Biology', 'Physics, Chemistry, Maths, Biology (PCMB)'], ['COMM', 'Commerce with Maths', 'Accountancy, Business Studies, Economics, Maths'],
  ['COM', 'Commerce without Maths', 'Accountancy, Business Studies, Economics'], ['ARTS', 'Humanities / Arts', 'History, Political Science, Geography, Psychology and similar']
];
const STREAM_NAME = Object.fromEntries(STREAMS.map(s => [s[0], s[1]]));
const STREAM810 = { PCM: 'Science with Maths (PCM)', PCB: 'Science with Biology (PCB)', COM: 'Commerce', ARTS: 'Humanities / Arts' };
const CLASSES = ['VIII', 'IX', 'X', 'XI', 'XII'];


function openFor(stream, need) {
  switch (need) {
    case 'ANY': return true;
    case 'PCM': return stream === 'PCM' || stream === 'PCMB';
    case 'PCB': return stream === 'PCB' || stream === 'PCMB';
    case 'PCMorB': return ['PCM', 'PCB', 'PCMB'].includes(stream);
    case 'M': return ['PCM', 'PCMB', 'COMM'].includes(stream);
  }
  return true;
}


/* ====================== SCORING ====================== */
const NEED_NOTE = { ANY: 'Open from any stream', PCM: 'Needs Science with Maths (PCM)', PCB: 'Needs Science with Biology (PCB)', PCMorB: 'Needs Science with Maths or Biology', M: 'Needs Maths in Class XI-XII' };
const COMF = ['finds it hard', 'still building', 'comfortable', 'very comfortable'];
const CHECKED = ['num', 'log', 'ver', 'spa'];
function compute(A, b, stream) {
  const theme = {};
  for (const t of Object.keys(THEMES)) theme[t] = pct(INTEREST.filter(i => i[1] === t).reduce((n, i) => n + (A['i_' + i[0]] || 0), 0), 9);
  const mot = Object.fromEntries(MOTIV.map(([id]) => [id, pct(A['m_' + id] || 0, 3)]));
  const lc = { V: 0, A: 0, R: 0, K: 0 }; LEARN.forEach(([id]) => { if (A['l_' + id]) lc[A['l_' + id]]++; });
  const lmax = Math.max(...Object.values(lc)), lead = Object.keys(lc).filter(k => lc[k] === lmax);
  const selfStr = Object.fromEntries(STRENGTH.map(([id]) => [id, pct(A['s_' + id] || 0, 3)]));
  const str = Object.assign({}, selfStr);
  // Quick checks: per skill, how many were answered and how many were right. When taken they share the weight with the self-rating.
  const chk = {};
  for (const sk of CHECKED) {
    const its = OBJ.filter(o => objSkill(o[0]) === sk && Number.isInteger(A['o_' + o[0]]));
    const right = its.filter(o => A['o_' + o[0]] === o[3]).length;
    chk[sk] = { n: its.length, c: right, self: selfStr[sk] };
    if (its.length) { const w = its.length >= 2 ? 0.5 : 0.35; str[sk] = Math.round((1 - w) * selfStr[sk] + w * (right / its.length) * 100); }
  }
  // Subject comfort (0-3 each), only for the subjects this student was asked about
  const sjList = SUBJ[b === '810' ? '810' : stream] || [];
  const subj = {};
  sjList.forEach(([id, name]) => { if (Number.isInteger(A['u_' + id])) subj[id] = { name, v: A['u_' + id] }; });
  const asked = new Set(FIELDS[b === '810' ? '810' : stream]);
  const ws = wsFromAnswers(A);
  const rows = AREAS.map(a => {
    const tw = Object.entries(a.themes), tsum = tw.reduce((n, [, w]) => n + w, 0);
    const themeFit = tw.reduce((n, [t, w]) => n + w * theme[t], 0) / tsum;
    const strFit = a.str.reduce((n, k) => n + str[k], 0) / a.str.length;
    // areas the student was not asked about count a little less than ones they confirmed, so unconfirmed areas do not tie with confirmed ones
    const field = asked.has(a.id) ? pct(A['f_' + a.id] || 0, 3) : themeFit * 0.85;
    let score = .55 * themeFit + .25 * field + .20 * strFit;
    const styleFit = wsFit(ws, a.id);
    if (ws) score += 0.12 * (styleFit - 50); // working style: about one-eighth of the ranking, never shown to the child
    // ---- Evidence: interest alone never makes a strong fit. Skills we could check, and comfort in the matching subjects, must agree.
    const interest = themeFit >= 60 ? 'High' : themeFit >= 40 ? 'Medium' : 'Low';
    const cs = a.str.filter(k => CHECKED.includes(k) && chk[k].n > 0);
    const nAns = cs.reduce((n, k) => n + chk[k].n, 0), nRight = cs.reduce((n, k) => n + chk[k].c, 0);
    const frac = nAns ? nRight / nAns : null;
    const skillClass = frac == null ? 'none' : frac >= 0.75 ? 'strong' : frac >= 0.5 ? 'mixed' : 'weak';
    const sjv = a.sj.filter(id => subj[id]).map(id => subj[id]);
    const sjAvg = sjv.length ? sjv.reduce((n, x) => n + x.v, 0) / sjv.length : null;
    const subjClass = sjAvg == null ? 'unknown' : sjAvg >= 2 ? 'ok' : sjAvg >= 1 ? 'mid' : 'weak';
    score += { strong: 3, mixed: 1, weak: -4, none: 0 }[skillClass] + { ok: 2, mid: 0, weak: -3, unknown: 0 }[subjClass];
    score = Math.max(0, Math.min(100, Math.round(score)));
    let verdict = 'r';
    if (interest === 'High' && skillClass === 'strong' && subjClass !== 'weak') verdict = a.cap ? 'a' : 'g';
    else if (interest !== 'Low' && (skillClass === 'strong' || skillClass === 'mixed') && subjClass !== 'weak') verdict = 'a';
    const skillTxt = cs.length ? cs.map(k => STRENGTH.find(s => s[0] === k)[1] + ' ' + chk[k].c + ' of ' + chk[k].n).join(', ')
      : (a.str.some(k => CHECKED.includes(k)) ? 'Quick checks not taken' : a.str.map(k => STRENGTH.find(s => s[0] === k)[1].toLowerCase()).join(' and ') + ' are self-rated only');
    const subjTxt = sjv.length ? a.sj.filter(id => subj[id]).slice(0, 2).map(id => subj[id].name + ': ' + COMF[subj[id].v]).join(', ') : 'Subject comfort not asked';
    const reasons = [];
    const ts = tw.filter(([t, w]) => w >= .3 && theme[t] >= 55).map(([t]) => THEMES[t].name);
    if (ts.length) reasons.push('your strong ' + ts.join(' and ') + ' side');
    if (asked.has(a.id) && (A['f_' + a.id] || 0) >= 2) reasons.push("you said you are curious about this field");
    const ss = a.str.filter(k => str[k] >= 67).map(k => STRENGTH.find(s => s[0] === k)[1].toLowerCase());
    if (ss.length) reasons.push('your ' + ss.join(' and ') + ' skills');
    const ev = { styleFit, interest, interestPct: Math.round(themeFit), skills: skillTxt, skillClass, subjects: subjTxt, subjClass, need: b === '810' ? NEED_NOTE[a.need] : 'Open with your subjects', verdict };
    return { a, score, reasons, ev, open: b === '810' ? true : openFor(stream, a.need) };
  }).sort((x, y) => y.score - x.score);
  const themeRank = Object.entries(theme).sort((x, y) => y[1] - x[1]);
  let streams = null;
  if (b === '810') {
    streams = Object.keys(STREAM810).map(g => {
      const list = rows.filter(r => r.a.grp === g).map(r => r.score).sort((x, y) => y - x).slice(0, 2);
      return [g, Math.round(list.reduce((n, v) => n + v, 0) / list.length)];
    }).sort((x, y) => y[1] - x[1]);
  }
  return { theme, themeRank, mot, lc, lead, str, selfStr, chk, subj, rows, streams, ws, flat: themeRank[0][1] < 35 };
}

// Notes for the counsellor who reviews a free report (never shown to the child).
function counsellorNotes(R, cls, stream, flags, durationSec) {
  const out = [];
  const q = [];
  if (Number.isFinite(durationSec)) q.push(Math.round(durationSec / 60) + ' min to complete');
  (flags || []).forEach(f => q.push({ 'same-answer': 'almost every answer is the same', 'too-fast': 'completed unusually fast', 'flat-profile': 'no strong likes showed' }[f] || f));
  out.push(['Answer quality', q.length ? q.join('; ') + '.' : 'No concerns noted.']);
  const gaps = CHECKED.filter(k => R.chk[k].n && Math.abs(R.chk[k].self - (R.chk[k].c / R.chk[k].n) * 100) >= 30)
    .map(k => STRENGTH.find(s => s[0] === k)[1] + ': rated ' + R.chk[k].self + '%, checked ' + R.chk[k].c + ' of ' + R.chk[k].n);
  const nChecked = CHECKED.reduce((n, k) => n + R.chk[k].n, 0);
  out.push(['Said vs checked', nChecked ? (gaps.length ? gaps.join('. ') + '.' : 'Ratings and checks agree.') : 'Quick checks were not taken.']);
  const open = R.rows.filter(r => r.open).slice(0, 5);
  const probe = open.filter(r => r.ev.verdict === 'r').map(r => r.a.name + ' (' + r.a.open.replace(/\.$/, '') + ')');
  out.push(['Areas to probe', probe.length ? probe.join('. ') + '.' : 'Every top area has supporting evidence.']);
  if (R.streams) { const d = R.streams[0][1] - R.streams[1][1]; out.push(['Stream watch-out', STREAM810[R.streams[0][0]] + ' leads' + (d <= 20 ? ', but ' + STREAM810[R.streams[1][0]] + ' is close. Discuss both with the family before Class X ends.' : ' by a clear margin. Still confirm marks and the school’s combinations.')]); }
  else out.push(['Timeline watch-out', cls === 'XII' ? 'Class XII: confirm which entrance exams are already registered and the application dates.' : 'Class XI: plan Class XII around the entrance exams or portfolios the top areas need.']);
  const lead = R.themeRank[0][0];
  const OPEN = { R: 'What did you build, fix or grow recently?', I: 'What is the hardest problem you enjoyed solving?', A: 'Which project of yours are you proudest of?', S: 'Whom did you help recently, and how did it feel?', E: 'When did you last lead something? What happened?', C: 'How do you plan a busy week?' };
  if (R.ws) {
    const top = R.rows.filter(r => r.open).slice(0, 5), hi = top.filter(r => r.ev.styleFit >= 65).map(r => r.a.name), lo = top.filter(r => r.ev.styleFit < 40).map(r => r.a.name);
    out.push(['Working style (not shown to the child)', R.ws.name + ': ' + R.ws.axes.map(a => a.lean + ' (' + a.strength + ')').join(', ') + '. ' + (hi.length ? 'Style supports: ' + hi.join(', ') + '. ' : '') + (lo.length ? 'Asks for stretch in: ' + lo.join(', ') + '. ' : '') + 'Based on 8 short style questions; confirm in conversation.']);
  }
  out.push(['Conversation openers', OPEN[lead] + ' Which subject would you drop if you had to?']);
  out.push(['Follow-up', cls === 'X' ? 'Parent call recommended before the Class XI subject choice.' : cls === 'XII' ? 'Counsellor call within a week; shortlist courses and exams with the parents.' : cls === 'XI' ? 'Counsellor call to plan the Class XII year.' : 'Parent conversation about foundations and subject choices over the next two years.']);
  return out;
}

/* ---------- extras for the backend ---------- */
const bandOf = cls => (['XI', 'XII'].includes(cls) ? '1112' : '810');

// Question ids a student must answer for this class/stream (the server validates submissions against this).
function expectedIds(b, stream) {
  const ids = INTEREST.map(i => 'i_' + i[0]).concat(MOTIV.map(m => 'm_' + m[0]), LEARN.map(l => 'l_' + l[0]), STRENGTH.map(s => 's_' + s[0]));
  return ids.concat(FIELDS[b === '810' ? '810' : stream].map(id => 'f_' + id));
}
function validAnswers(answers, b, stream) {
  if (!answers || typeof answers !== 'object') return false;
  if (STYLE.some(([id]) => answers['y_' + id] !== undefined && !(Number.isInteger(answers['y_' + id]) && answers['y_' + id] >= 0 && answers['y_' + id] <= 3))) return false;
  if (OBJ.some(([id]) => answers['o_' + id] !== undefined && !(Number.isInteger(answers['o_' + id]) && answers['o_' + id] >= 0 && answers['o_' + id] <= 3))) return false;
  if ((SUBJ[b === '810' ? '810' : stream] || []).some(([id]) => answers['u_' + id] !== undefined && !(Number.isInteger(answers['u_' + id]) && answers['u_' + id] >= 0 && answers['u_' + id] <= 3))) return false;
  return expectedIds(b, stream).every(id => {
    const v = answers[id];
    return id.startsWith('l_') ? ['V', 'A', 'R', 'K'].includes(v) : Number.isInteger(v) && v >= 0 && v <= 3;
  });
}
// Data-quality flags for the reviewer: not a judgement on the child, just "look at this one before releasing".
function qualityFlags(answers, b, stream, durationSec, R) {
  const flags = [];
  const rated = expectedIds(b, stream).filter(id => !id.startsWith('l_')).map(id => answers[id]);
  const same = Math.max(...[0, 1, 2, 3].map(v => rated.filter(x => x === v).length));
  if (same / rated.length >= 0.95) flags.push('same-answer');
  if (Number.isFinite(durationSec) && durationSec < 150) flags.push('too-fast');
  if (R.flat) flags.push('flat-profile');
  return flags;
}
// What is stored per student: small, and enough to build every report without re-running anything.
function summarize(answers, cls, stream, durationSec) {
  const b = bandOf(cls), R = compute(answers, b, stream);
  const open = R.rows.filter(r => r.open);
  return {
    band: b,
    scores: { theme: R.theme, mot: R.mot, str: R.str, lc: R.lc, lead: R.lead, leaning: R.streams ? R.streams[0][0] : null },
    topAreas: open.slice(0, 3).map(r => ({ id: r.a.id, name: r.a.name, score: r.score })),
    flags: qualityFlags(answers, b, stream, durationSec, R)
  };
}

return { STYLE, WS_AXES, WS_NAMES, AREA_STYLE, wsFromAnswers, OBJ, SUBJ, COMF, objSkill, subjFor, counsellorNotes, NEED_NOTE, THEMES, INTEREST, MOTIV, MOTIV_TXT, LEARN, LEARN_TXT, STRENGTH, OPT, AREAS, AREA, FIELDS, STREAMS, STREAM_NAME, STREAM810, CLASSES,
  pct, openFor, compute, bandOf, expectedIds, validAnswers, qualityFlags, summarize };
});
