// NavaSetu detailed career report: question banks (server-held; answer keys are never sent to the browser).
// Instruments are ORIGINAL item sets built on openly published frameworks: Holland RIASEC interest themes, a four-preference
// personality-style model (Jung/Myers tradition, NOT the trademarked MBTI instrument), work-values (Super/Schein tradition),
// VARK-style learning preferences, and short ability checks. Not a clinical test; results are guidance for a counsellor to review.
export const LIK = [['Not like me at all', 1], ['Not much like me', 2], ['Somewhat like me', 3], ['Quite like me', 4], ['Very much like me', 5]];
export const LIK_ENJOY = [['Dislike it', 1], ['Not keen', 2], ['It is okay', 3], ['Like it', 4], ['Love it', 5]];

// ---- Career awareness / planning stage (profiling) ----
export const PLAN = [
  ['p1', 'I have a fairly clear idea of what I want to become.'],
  ['p2', 'I know which subjects or courses I need for the careers I like.'],
  ['p3', 'I have talked to someone who works in a career I like.'],
  ['p4', 'I have a plan for what to do after school, and a back-up plan.'],
  ['p5', 'I know the entrance exams or admission steps for my chosen path.'],
  ['p6', 'I regularly read or watch things to learn about careers.']
];

// ---- Personality: Big Five (OCEAN). 8 statements per trait, about half reverse-keyed (rv:1). Original wording for teens.
// Items: [id, trait, statement, reverse]. Trait N is scored as "Emotional Steadiness" (higher = calmer) in the report.
export const BIG = [
  ['o1','O','I enjoy learning about new and unusual things.',0],['o2','O','I like to imagine, invent or think up new ideas.',0],['o3','O','I get bored by things that need thinking differently.',1],['o4','O','I enjoy art, music, stories or nature deeply.',0],
  ['o5','O','I prefer doing things the way they have always been done.',1],['o6','O','I like to ask "what if?" and explore different answers.',0],['o7','O','I am curious about how the world and other cultures work.',0],['o8','O','I do not like trying new foods, places or hobbies.',1],
  ['c1','C','I finish my homework and tasks on time.',0],['c2','C','I keep my things and my study space tidy.',0],['c3','C','I often leave things to the last minute.',1],['c4','C','I make a plan before I start something big.',0],
  ['c5','C','I get easily distracted when I should be working.',1],['c6','C','I keep working until the job is done properly.',0],['c7','C','I often forget or lose things I need.',1],['c8','C','I set goals and work steadily towards them.',0],
  ['e1','E','I feel full of energy when I am with other people.',0],['e2','E','I enjoy starting conversations with new people.',0],['e3','E','I prefer to stay quietly in the background in a group.',1],['e4','E','I like being the centre of attention at times.',0],
  ['e5','E','I find big, noisy gatherings tiring.',1],['e6','E','I speak up easily in class or in a group.',0],['e7','E','I feel shy when I meet people for the first time.',1],['e8','E','I am cheerful and talkative most of the time.',0],
  ['a1','A','I try to be kind and helpful to others.',0],['a2','A','I find it easy to forgive people.',0],['a3','A','I sometimes argue just to win, even if I am not sure.',1],['a4','A','I listen carefully to what others feel.',0],
  ['a5','A','I find it hard to trust people.',1],['a6','A','I enjoy working in a team and sharing credit.',0],['a7','A','I get irritated when others do not agree with me.',1],['a8','A','I care when someone else is upset or left out.',0],
  ['n1','N','I worry a lot about things going wrong.',0],['n2','N','I stay calm even when I am under pressure.',1],['n3','N','My mood changes quickly and easily.',0],['n4','N','I feel nervous before tests or performances.',0],
  ['n5','N','I bounce back quickly after a disappointment.',1],['n6','N','Small problems upset me a lot.',0],['n7','N','I feel confident and relaxed most of the time.',1],['n8','N','I get upset or angry quickly.',0]
];
export const TRAITS = ['O', 'C', 'E', 'A', 'N'];

// ---- Interests: Holland RIASEC, 8 items per theme; first 6 per theme are used for Classes VIII-X ----
export const INT = [
  ['r1','R','Fixing or assembling things with tools'],['r2','R','Working outdoors, such as gardening, trekking or farming'],['r3','R','Operating or repairing machines, cycles or electronics'],
  ['r4','R','Building models, furniture or structures'],['r5','R','Playing sports or physical activities for long periods'],['r6','R','Working with animals or plants'],
  ['r7','R','Learning how engines, motors or tools work'],['r8','R','Doing jobs where you use your hands and see a finished product'],
  ['i1','I','Doing science experiments to find out why something happens'],['i2','I','Solving difficult maths or logic puzzles'],['i3','I','Reading about discoveries in science, space or nature'],
  ['i4','I','Collecting information and drawing conclusions from it'],['i5','I','Understanding how living things and the human body work'],['i6','I','Asking "why?" and "how?" about everything'],
  ['i7','I','Writing a computer program to solve a problem'],['i8','I','Working on a long research-style project'],
  ['a1','A','Drawing, painting, designing or crafting'],['a2','A','Writing stories, poems or scripts'],['a3','A','Acting, dancing, singing or playing an instrument'],
  ['a4','A','Making videos, photographs or digital art'],['a5','A','Designing clothes, rooms or posters'],['a6','A','Thinking of original ideas that nobody has tried'],
  ['a7','A','Visiting museums, galleries or watching creative performances'],['a8','A','Expressing yourself freely, without fixed rules'],
  ['s1','S','Helping classmates understand a lesson'],['s2','S','Listening to a friend who is upset and supporting them'],['s3','S','Volunteering for a social cause'],
  ['s4','S','Teaching or guiding younger children'],['s5','S','Working in a group where everyone helps each other'],['s6','S','Caring for someone who is unwell or needs help'],
  ['s7','S','Resolving arguments between friends'],['s8','S','Learning how people think and feel'],
  ['e1','E','Leading a team for a school event or competition'],['e2','E','Convincing others to accept your idea'],['e3','E','Starting a small business or selling something'],
  ['e4','E','Taking risks to win or achieve a big goal'],['e5','E','Debating or speaking in front of an audience'],['e6','E','Organising an event and managing people and money'],
  ['e7','E','Being in charge and making decisions'],['e8','E','Reading about how businesses and organisations are run'],
  ['c1','C','Keeping notes, files and records neat'],['c2','C','Working with numbers, tables or accounts'],['c3','C','Following clear rules and procedures exactly'],
  ['c4','C','Checking work carefully to find errors'],['c5','C','Planning a budget or a timetable'],['c6','C','Sorting and organising information or things'],
  ['c7','C','Using spreadsheets or filling forms accurately'],['c8','C','Doing steady, routine work with a clear finish']
];
export const THEME_ORDER = ['R', 'I', 'A', 'S', 'E', 'C'];

// ---- Career motivators (work values): 4 items each ----
export const MOT = [
  ['creativity','Creativity',['I want a career where I can create and invent new things.','I would feel bored in a job with no room for new ideas.','I enjoy making things in my own original way.','I would like my work to be known for its originality.']],
  ['social','Social Service',['I want my work to make life better for others.','I would choose a lower salary to serve society.','I feel proud when I help people in need.','I want a career that contributes to the nation or community.']],
  ['adventure','Adventure',['I want a career with travel and new places.','I enjoy situations with some risk and excitement.','I do not want to do the same thing in the same place every day.','I would like work that tests my courage and fitness.']],
  ['independence','Independence',['I want to decide how and when I do my work.','I would like to be my own boss one day.','I work best when nobody keeps checking on me.','I prefer taking my own decisions to following orders.']],
  ['learning','Continuous Learning',['I want to keep learning new things throughout my career.','I enjoy studying and getting better at my subject.','I would like a job where knowledge keeps growing.','I like challenges that make me learn new skills.']],
  ['pace','High Paced Environment',['I enjoy work that is fast and full of deadlines.','I perform well under pressure.','I like it when many things happen at once.','I get restless when work is slow.']],
  ['structure','Structured Work Environment',['I want a job with clear rules and duties.','I like knowing exactly what is expected of me.','I prefer a steady routine and job security.','I am comfortable in an orderly workplace with clear levels.']]
];

// ---- Learning style (VARK-type): options V/A/R/K ----
export const LEARN = [
  ['l1','When learning something new in class, what helps you most?',[['V','Diagrams, charts and pictures'],['A','Listening to the teacher and discussing'],['R','Reading the book and writing notes'],['K','Doing an activity or experiment']]],
  ['l2','Before an exam you prefer to…',[['V','Colour-code notes and draw mind maps'],['A','Explain the topic aloud to someone'],['R','Rewrite notes and make summaries'],['K','Solve practice problems or build a model']]],
  ['l3','To find a new place you would…',[['V','Look at a map'],['A','Ask someone for directions'],['R','Read written directions'],['K','Start walking and figure it out']]],
  ['l4','When you get a new gadget you…',[['V','Follow the pictures in the guide'],['A','Ask someone to show you'],['R','Read the manual'],['K','Start pressing buttons and exploring']]],
  ['l5','You remember a lesson best when…',[['V','You can picture the diagram or board'],['A','You can recall what was said'],['R','You can recall what you wrote'],['K','You did something with it']]],
  ['l6','Which homework do you enjoy most?',[['V','Making a poster or chart'],['A','Giving a talk or discussion'],['R','Writing an essay'],['K','Making a working model']]],
  ['l7','When you are stuck on a problem you…',[['V','Draw it out'],['A','Talk it through with someone'],['R','Look up and read about it'],['K','Try different things until it works']]],
  ['l8','In a long lecture you pay most attention when…',[['V','There are slides and visuals'],['A','The speaker is lively and interactive'],['R','You can take detailed notes'],['K','There are demonstrations or breaks to move']]],
  ['l9','To remember a phone number you…',[['V','Picture the digits'],['A','Say it aloud'],['R','Write it down'],['K','Tap it out on a keypad']]],
  ['l10','You would rather learn a skill (e.g. cooking) by…',[['V','Watching a video'],['A','Being told how by an expert'],['R','Reading a recipe'],['K','Trying it yourself']]],
  ['l11','When choosing a book or website you like one with…',[['V','Many pictures and graphs'],['A','Conversations and stories to hear'],['R','Lots of clear text'],['K','Projects and activities']]],
  ['l12','To explain an idea to a friend you would…',[['V','Draw a sketch'],['A','Explain in words'],['R','Write it out'],['K','Show it with an example or demo']]]
];
export const LEARN_NAME = { V: 'Visual', A: 'Auditory', R: 'Read / Write', K: 'Kinesthetic' };

// ---- Abilities ----
export const ABL = [
  ['num','Numerical','Working with numbers, percentages and calculations'],
  ['log','Logical','Reasoning, spotting patterns, solving puzzles'],
  ['ver','Verbal','Understanding and using language, speaking and writing'],
  ['org','Administrative & Organizing','Planning, keeping records, managing time and tasks'],
  ['spa','Spatial & Visualization','Picturing shapes, maps and designs in your mind'],
  ['lead','Leadership & Decision Making','Guiding others and taking decisions'],
  ['soc','Social & Cooperation','Understanding people and working in a team'],
  ['mech','Mechanical','Understanding how machines and tools work and fixing them']
];
export const ABL_SELF = [
  ['sn1','num','I can do calculations quickly and correctly.'],['sn2','num','I am comfortable with percentages, ratios and graphs.'],['sn3','num','I enjoy and do well in maths questions.'],
  ['sl1','log','I can spot the pattern in a series or puzzle.'],['sl2','log','I can reason step by step to reach a conclusion.'],['sl3','log','I find the flaw in an argument easily.'],
  ['sv1','ver','I can explain my ideas clearly in speech.'],['sv2','ver','I write well and have a good vocabulary.'],['sv3','ver','I understand what I read quickly.'],
  ['so1','org','I plan my time and finish my work on schedule.'],['so2','org','I keep my work, notes and belongings in order.'],['so3','org','I can manage details and records without mistakes.'],
  ['sp1','spa','I can imagine how an object looks from another side.'],['sp2','spa','I read maps, plans and diagrams easily.'],['sp3','spa','I am good at drawing or sketching what I see.'],
  ['sd1','lead','Others look to me to take charge in a group.'],['sd2','lead','I can take a decision and stand by it.'],['sd3','lead','I can motivate others towards a goal.'],
  ['sc1','soc','I understand how others feel without being told.'],['sc2','soc','I work well and cooperate in a team.'],['sc3','soc','People find it easy to talk to me.'],
  ['sm1','mech','I understand how machines and gadgets work.'],['sm2','mech','I can fix or assemble things.'],['sm3','mech','I am careful and skilled with tools.']
];
// Objective checks. k = correct option index (server only). lv:1 = all classes, lv:2 = Class XI-XII only.
export const ABL_OBJ = [
  { id:'on1', a:'num', lv:1, q:'A shirt costs Rs 800. It is sold at a 15% discount. What is the selling price?', o:['Rs 680','Rs 700','Rs 720','Rs 120'], k:0 },
  { id:'on2', a:'num', lv:1, q:'If 6 pens cost Rs 90, what is the cost of 10 pens?', o:['Rs 120','Rs 150','Rs 160','Rs 180'], k:1 },
  { id:'on3', a:'num', lv:1, q:'What is 25% of 240 added to 10% of 300?', o:['80','90','100','110'], k:1 },
  { id:'on4', a:'num', lv:2, ex:['COM','ARTS'], q:'A train 150 m long passes a pole in 10 seconds. How long will it take to cross a 350 m platform?', o:['25 s','30 s','33.3 s','35 s'], k:2 },
  { id:'on5', a:'num', lv:2, q:'Price rises 20% and then falls 20%. Compared with the original, the final price is…', o:['Same','4% lower','4% higher','2% lower'], k:1 },
  { id:'ol1', a:'log', lv:1, q:'Find the next number: 2, 6, 12, 20, 30, …', o:['38','40','42','44'], k:2 },
  { id:'ol2', a:'log', lv:1, q:'All roses are flowers. Some flowers fade quickly. Which must be true?', o:['All roses fade quickly','Some roses fade quickly','Roses are flowers','No rose fades quickly'], k:2 },
  { id:'ol3', a:'log', lv:1, q:'Find the odd one out: 16, 25, 36, 48, 49', o:['25','36','48','49'], k:2 },
  { id:'ol4', a:'log', lv:2, q:'A is taller than B; C is shorter than B; D is taller than A. Who is the shortest?', o:['A','B','C','D'], k:2 },
  { id:'ol5', a:'log', lv:2, q:'Find the next term: 3, 5, 9, 17, 33, …', o:['49','63','65','67'], k:2 },
  { id:'ov1', a:'ver', lv:1, q:'Choose the word closest in meaning to "ABUNDANT".', o:['Scarce','Plentiful','Costly','Rapid'], k:1 },
  { id:'ov2', a:'ver', lv:1, q:'Choose the opposite of "TRANSPARENT".', o:['Clear','Thin','Opaque','Bright'], k:2 },
  { id:'ov3', a:'ver', lv:1, q:'Pick the correct sentence.', o:['Neither of the boys are present.','Neither of the boys is present.','Neither of the boys were present.','Neither the boys is present.'], k:1 },
  { id:'ov4', a:'ver', lv:2, q:'"Reticent" most nearly means…', o:['Talkative','Reserved','Angry','Careless'], k:1 },
  { id:'ov5', a:'ver', lv:2, q:'Complete the analogy: Author : Book :: Architect : ?', o:['Building','Brick','Site','Engineer'], k:0 },
  { id:'os1', a:'spa', lv:1, q:'A cube is painted red on all faces and cut into 27 equal small cubes. How many small cubes have exactly one red face?', o:['4','6','8','12'], k:1 },
  { id:'os2', a:'spa', lv:1, q:'Which shape can be folded from a flat net of six identical squares?', o:['Pyramid','Cylinder','Cube','Cone'], k:2 },
  { id:'os3', a:'spa', lv:1, q:'You face north, turn right, then turn left, then turn right again. Which way do you face now?', o:['North','East','South','West'], k:1 },
  // Applied reasoning for planning, people and leadership, and more mechanical checks. Every key is a verifiable calculation or an unambiguous best action.
  { id:'oo1', a:'org', lv:1, q:'Today is Monday. A project needs research (2 days), then writing (2 days), then review (1 day), done one after another. If you start today and count Monday as day 1, on which day will it be finished?', o:['Thursday','Friday','Saturday','Sunday'], k:1 },
  { id:'oo2', a:'org', lv:1, q:'You have three tasks and can do one at a time. Task A takes 30 minutes and is due in 3 hours. Task B takes 1 hour and is due in 90 minutes. Task C takes 20 minutes and is due in 40 minutes. Which order meets every deadline?', o:['A, B, C','B, C, A','C, B, A','C, A, B'], k:2 },
  { id:'oo3', a:'org', lv:2, q:'You plan 4 study sessions of 45 minutes each, with a 10-minute break between sessions (none after the last one). If you start at 9:00, when does the last session end?', o:['12:00','12:20','12:30','12:40'], k:2 },
  { id:'oc1', a:'soc', lv:1, q:'Four friends must each take one job at a school fair: poster, accounts, announcements or setting up. Asha dislikes speaking in public. Bela is good with numbers. Chirag is the best speaker. Dev is strong and likes lifting things. Which plan makes the best use of everyone\'s strengths?', o:['Asha: poster, Bela: accounts, Chirag: announcements, Dev: setting up','Asha: announcements, Bela: poster, Chirag: accounts, Dev: setting up','Asha: accounts, Bela: announcements, Chirag: poster, Dev: setting up','Asha: poster, Bela: announcements, Chirag: accounts, Dev: setting up'], k:0 },
  { id:'oc2', a:'soc', lv:1, q:'In a group project, one member has not done their part and the deadline is tomorrow. What is the best first step?', o:['Quietly do their part and say nothing','Complain about them to the whole class','Ask them privately what is stopping them and offer to share the remaining work','Remove their name from the project'], k:2 },
  { id:'oc3', a:'soc', lv:2, q:'A friend tells you they feel left out of the group. What is the most helpful response?', o:['Tell them they are being too sensitive','Listen without interrupting, then ask what would help','Change the subject to cheer them up','Tell the group to apologise to them'], k:1 },
  { id:'od1', a:'lead', lv:1, q:'You are leading a class event with a budget of Rs 5,000. Plan A (hall plus snacks) costs Rs 4,400. Plan B (hall, snacks and decorations) costs Rs 5,200. Which decision is best?', o:['Choose Plan B and ask for extra money later','Choose Plan A, which stays within the budget','Choose Plan B and cut the snacks without telling anyone','Cancel the event'], k:1 },
  { id:'od2', a:'lead', lv:1, q:'You are leading a team and two members disagree about the next step. You have only 10 minutes. What should you do?', o:['Hear each of them briefly, then decide and explain your reason','Let them argue until time runs out','Decide at once without listening to either','Postpone the decision to another day'], k:0 },
  { id:'od3', a:'lead', lv:2, q:'Halfway to a deadline you see that your team\'s plan is failing. What should a leader do first?', o:['Blame the person who made the plan','Find out what is going wrong, adjust the plan and tell the team clearly','Hide the problem until the end','Wait and hope it improves'], k:1 },
  { id:'om3', a:'mech', lv:1, q:'A lever has a load 1 m from the pivot. You push down on the other end, 2 m from the pivot. Compared with the load, the force you need is…', o:['Double the load','Equal to the load','Half of the load','Four times the load'], k:2 },
  { id:'om4', a:'mech', lv:1, q:'On a bicycle, the front gear has 40 teeth and the rear gear has 20 teeth. When you turn the pedals once, the rear wheel turns…', o:['Half a turn','Once','Twice','Four times'], k:2 },
  { id:'om5', a:'mech', lv:1, q:'A single fixed pulley is used to lift a bucket. What does the pulley change?', o:['The weight of the bucket','The direction of the force you pull','How far the bucket rises','Nothing at all'], k:1 },
  // Stream-specific quick checks (st = only these streams are asked; ex = these streams are not asked)
  { id:'on6', a:'num', lv:1, st:['COM','COMM'], q:'A shopkeeper buys an article for Rs 500 and sells it for Rs 600. What is the profit percentage?', o:['10%','20%','16.7%','25%'], k:1 },
  { id:'on7', a:'num', lv:1, st:['COM','COMM'], q:'Simple interest on Rs 5,000 at 8% per year for 3 years is…', o:['Rs 1,000','Rs 1,200','Rs 1,500','Rs 2,400'], k:1 },
  { id:'on8', a:'num', lv:2, st:['COMM'], q:'The cost price is Rs 400 and the shop wants a 25% profit. What should the selling price be?', o:['Rs 450','Rs 500','Rs 525','Rs 100'], k:1 },
  { id:'on9', a:'num', lv:2, st:['PCM','PCMB'], q:'If x + 1/x = 3, what is the value of x² + 1/x²?', o:['5','7','9','11'], k:1 },
  { id:'on10', a:'num', lv:1, st:['PCB','PCMB'], q:'A syrup has 5 mg of a drug in every 10 ml. How many mg are there in 40 ml?', o:['10 mg','20 mg','25 mg','50 mg'], k:1 },
  { id:'ol6', a:'log', lv:1, st:['ARTS','COM','COMM'], q:'All laws passed by Parliament apply to every citizen. The Companies Act was passed by Parliament. What follows?', o:['The Companies Act applies to every citizen','Only some citizens must follow it','It was passed by the courts','No citizen must follow it'], k:0 },
  { id:'ol7', a:'log', lv:2, st:['ARTS','COM','COMM'], q:'"Crime fell after new streetlights were installed, so the streetlights caused the fall." What is the weakness in this argument?', o:['It treats two events happening together as proof of cause','It uses too many numbers','It talks about crime','It has no conclusion'], k:0 },
  { id:'ol8', a:'log', lv:2, st:['PCB','PCMB'], q:'A medicine is tried on 100 patients. 60 get the medicine and 40 get a sugar pill. 45 of the 60 improve, and 12 of the 40 improve. What is the fairest conclusion?', o:['The medicine seems to help','The sugar pill works better','There is no difference','The study proves a cure'], k:0 },
  { id:'ov6', a:'ver', lv:1, st:['ARTS','COM','COMM'], q:'What does the idiom "to beat around the bush" mean?', o:['To avoid coming to the main point','To hit something hard','To walk in a garden','To argue loudly'], k:0 },
  { id:'ov7', a:'ver', lv:2, st:['ARTS','COM','COMM'], q:'Choose the best word: The judge\'s verdict was ____; no one could challenge it.', o:['ambiguous','unequivocal','tentative','casual'], k:1 },
  { id:'os5', a:'spa', lv:1, st:['PCM','PCMB'], q:'A 2 by 2 grid is made of 4 small squares. How many squares of all sizes can you find in it?', o:['4','5','6','8'], k:1 },
  { id:'om1', a:'mech', lv:1, st:['PCM','PCMB','PCB','COM','COMM','ARTS'], q:'Two gears mesh together. If the first turns clockwise, the second turns…', o:['Clockwise','Anticlockwise','It does not turn','It depends on the size'], k:1 },
  { id:'om2', a:'mech', lv:2, st:['PCM','PCMB'], q:'A balanced see-saw has its pivot in the middle. A 10 kg weight sits 2 m to the left. What weight 1 m to the right balances it?', o:['5 kg','10 kg','20 kg','40 kg'], k:2 },
  { id:'os4', a:'spa', lv:2, q:'A paper is folded in half twice, and one hole is punched through the centre of the folded square. How many holes appear when it is opened?', o:['1','2','4','8'], k:2 }
];

// ---- Subjects: how much the student enjoys / does well in each ----
export const SUBJ = {
  b810: [['math','Mathematics'],['sci','Science'],['soc','Social Science'],['eng','English'],['lang','Hindi / other language'],['comp','Computers'],['art','Art & craft / music'],['pe','Physical education']],
  PCM: [['phy','Physics'],['chem','Chemistry'],['math','Mathematics'],['eng','English'],['comp','Computer Science / IP']],
  PCB: [['phy','Physics'],['chem','Chemistry'],['bio','Biology'],['eng','English']],
  PCMB: [['phy','Physics'],['chem','Chemistry'],['math','Mathematics'],['bio','Biology'],['eng','English']],
  COMM: [['acc','Accountancy'],['bst','Business Studies'],['eco','Economics'],['math','Mathematics'],['eng','English']],
  COM: [['acc','Accountancy'],['bst','Business Studies'],['eco','Economics'],['eng','English'],['comp','Informatics Practices or Computer Science']],
  ARTS: [['his','History'],['pol','Political Science'],['geo','Geography'],['psy','Psychology / Sociology'],['eng','English']]
};

// Working-style questions: "which sounds more like you?" Each has a left statement (index 0-1 of the answer) and a right statement (2-3).
// Answer 0 = left is very true, 1 = left is a little truer, 2 = right is a little truer, 3 = right is very true.
// Scale E: Reflective (left) / Outgoing (right). N: Practical / Imaginative. T: Logic-first / People-first. J: Planned / Flexible.
// The first two items of each scale are also asked in the free test; the third is detailed-only.
import E from './careerEngine.js';
// The first two items of each scale are the free-test items (single source of truth: the free engine); the detailed test adds one more per scale.
export const STYLE = E.STYLE.concat([
  ['ye3', 'E', 'I prefer working alone or with one partner.', 'I prefer working in a bigger team.'],
  ['yn3', 'N', 'I notice details and facts first.', 'I notice patterns and possibilities first.'],
  ['yt3', 'T', 'Giving honest, direct feedback comes easily to me.', 'I soften feedback so that nobody feels hurt.'],
  ['yj3', 'J', 'I like decisions to be settled.', 'I like to keep my options open.']
]);
export const STYLE_FREE = E.STYLE.map(x => x[0]);
export const STYLE_EXTRA = STYLE.filter(x => x[0].endsWith('3'));
