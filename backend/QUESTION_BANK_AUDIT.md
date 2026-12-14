# Question bank audit (Build 21)

## What was wrong
1. Career-area scores ignored the stream, so Health Science could rank first for a PCM student although it was closed to them.
2. People, planning and leading skills were self-rated only, while number, logic, words and space were checked. This tilted results towards service careers.
3. Interest scores sat in a narrow band, so everything read "High" and the favourite won by a hair.
4. One wrong answer key: the train and platform question (150 m train, 350 m platform, 10 s) is 33.3 s, not 25 s.
5. Mechanical had only 1-2 checks; one PCB subject item was double-barrelled; some careers had no path (Manufacturing, Pharmacy, Nursing, Aerospace, and others).

## What changed
- Free test: 8 quick checks (2 per skill) and a subject-comfort page per stream.
- Each career area is shown with three checks (interest, skills evidence, subjects) and a verdict: Strong fit, Promising, Interest only. A Strong fit needs high interest AND a checked skill.
- Detailed test: 12 new checkable items (organising, people, leading, mechanical); path scores are spread around the student's own average over OPEN paths only.
- 45 career paths in 20 clusters (14 added), none empty.
- Class XI-XII: closed careers are never shown. Routes and occupations are tailored (for example, no pilot/CPL for non-PCM, no BTech route for PCB, Army wing only for NDA outside PCM/PCMB).
- Free report: the child sees the short frozen format; a counsellor sees the detailed version and a staff-only counsellor panel.

## How it was checked
test/question-bank.test.js (100 checks): every objective answer is keyed independently by its text and compared with the stored key; four distinct options each; per-skill item counts for every stream; 60 random students per stream through both engines (no closed career, no closed-route wording, no medical career for PCM); the demo PCM profile no longer ranks Health or Hospitality.
Old approved reports are not recomputed. In-progress detailed drafts must answer the new quick-check questions.
