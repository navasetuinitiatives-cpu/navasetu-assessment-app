# Build 23: NS CRM features in the assessment backend

Additive only. Build 22 is the revert point: redeploy it (Railway > Deployments, or re-upload the Build 22 zip) and the app is exactly as before.
The new tables stay in the database and do no harm. (Note: the existing `lead_activity` table is NS's old email log and was left alone; the new history is `lead_timeline`.)

## What is new
- Leads from NS CRM appear in Leads under three new categories: Schools and institutions, Admissions and counselling clients, Working professionals. A sub-category filter appears when one is chosen. Key prefix `m:`.
- New stages: Identified, Outreach sent, Follow-up pending, Proposal sent, Counselling 2 delivered, Counselling 3 delivered.
- "+ Add lead" on the Leads page. Edit details, priority (Urgent/High/Medium/Low), extra contacts and a single timeline on every lead page (all lead types).
- Messages tab with unread badge and chat on each lead page. Rules: admins can message anyone, singly or in a group; admin-to-admin chats are seen only by the admins in them; counsellors can message admins only; a counsellor never sees other counsellors or their names (a message to all counsellors becomes a private conversation with each). A counsellor can chat about a lead only if it is assigned to them. Each person can "clear for me".
- Email: Gmail API (OAuth) like NS CRM, with attachments picked from the resource library; Resend remains a fallback. Every send is logged with the attachment names.

## To turn email on (you add these in Railway > backend > Variables; I have not copied any secret)
GMAIL_OAUTH_CLIENT_ID, GMAIL_OAUTH_CLIENT_SECRET, GMAIL_OAUTH_REFRESH_TOKEN (same values NS CRM uses), optional GMAIL_SENDER.

## Imported from NS CRM (copied, nothing removed there)
56 leads (original owner kept as text "Earlier owner in NS CRM", leads left unassigned), 7 extra contacts, 139 history entries (email bodies shortened to subject and recipient), 8 appointments as calendar events. Not copied: assessment report files, the 19 library files, the old staff chat.

## Tests
career, master, career-ui, question-bank, crm (new), chat (new): all pass.

## 23b: lead page and new lead as in NS CRM (backend colours and styling kept)
Lead page: header with stage, counsellor, priority, "Message about this lead", "Schedule appointment"; tabs Info, Timeline & comments, Emails sent, Appointments, Team chat. Category move for added leads. Email composed on the page: recipients (To/Cc/Bcc from the lead and its other contacts), subject, message, attachments from the library or your computer.
New Lead form: same fields and order as NS CRM.
Files that must all be uploaded: src/routes/chat.js (new), src/routes/master.js, src/utils/leadMail.js, src/server.js, public/admin-crm.js, public/admin-home.js, public/admin.html, src/migrations/schema.sql, plus test/.

## 23c
- "+ Add Lead" on the Leads tab now opens the new lead form (with Category). Category can be set or changed on any lead (Info tab > Category) and filtered in the list.
- Stage colours are pastel and follow progress (new = sky blue, contacted = yellow, ... won = green, closed = red).
- Learning Curve > School leads sub-tab removed. Its 2 existing rows remain in the database (table cd_school_leads), untouched.
- Database: lead_meta.subcategory column (already applied in Neon).

## Build 23d
- One "+ Add lead" button (the old one at the top of the Leads tab is gone).
- Category is edited only where it is shown: a dropdown in each row of the Leads list and next to the name on the lead page. The separate Category card is removed.
- Call and WhatsApp on the lead page are buttons.
- New Assessment tab on every lead: choose class/career stage, Generate Client ID (e.g. NS12CNM-0001), set status. New table lead_assessment_ids (already applied in Neon). Linking to the assessment dashboard comes later.
- master.js MUST be uploaded (the live one was older, which caused "Route not found").

## Build 23e
- Category dropdown removed from the Leads list (it stays on the lead page header). Only admin-home.js changed.

## Build 23f - one list of 12 categories
- Category and lead type are now the same thing: A&C - School, A&C - UG, A&C - PG, Online - UG, Online - PG, WX, LC, TW, Def Sch, Pub Sch, Pvt Sch, SPS.
- Add / Edit lead: a single Category dropdown (no separate lead type). Lead page: dropdown beside the name. Leads list: coloured capsule per category, no dropdown.
- Top row buttons and the "All categories" filter use the same 12. Home tiles too.
- App leads are picked up automatically: LC (students and individuals), SPS (school programme), TW (teacher wellness).
- Existing leads are not changed in the database. Old NS CRM wording is shown under the nearest new category (Defence Schools = Def Sch, Private Schools = Pvt Sch, Government Schools = Pub Sch, Career Counselling - School = A&C - School, Foreign UG = A&C - UG, Online MBA/Ex-MBAs = WX). Two leads with no match show a dash until you set a category.
- Whole row takes the stage colour and changes when the stage changes.
- Files changed: src/routes/master.js, public/admin-home.js, public/admin-crm.js (plus tests and notes).

## Build 23g
- Row colour now fills every cell (the table's own cell colours were hiding it). Only public/admin-home.js changed since 23f.

## Build 23h
- Leads list: stage is a coloured capsule (change it on the lead page; the list refreshes when you go back). Row tint removed. New "Last updated" column (latest of: stage change, note, communication, edit).
- Home: Total / Open / Won (plan taken) / Lost (closed) tiles, Needs attention (unassigned pool), By counsellor with conversion %, Recently updated. Existing counsellor cards stay below.
- Files changed since 23g: src/routes/master.js, public/admin-home.js.

## Build 23i
- Counsellor cards and staff lists always in the order Vibhuti, Sahil, Poonam, Suvidha, Pratyusha, then anyone added later (oldest first). Only src/routes/master.js changed since 23h.

## Build 24
- Student Career analysis tab: "Entrance exams to plan for" now follows the top careers. For each career: After school and After graduation, official links, and a Career library link. Only exams checked on official sites (16 Dec 2026) or in the NavaSetu UG Entrance Guide (June 2026) are shown. Exams not yet verified (Army TES, AFCAT, SSC, state police, CUET-PG, UGC NET) are not listed.
- Counsellor panel in the free report: new "Talking points" block for the top career areas with exams and colleges. Colleges follow NIRF India Rankings 2025 order (no popularity score exists). Hidden from the child.
- CLAT is no longer tagged to police. Data lives in public/career-routes.js (edit there; update the LAST date after each check). Refresh after each NIRF release and exam notification.

## Build 25 - counsellor identity and mobile
- Student dashboard/report show ONLY the assigned counsellor. Unassigned, or no photo uploaded: the NavaSetu crest and "NavaSetu Career Counselling Team" - never another staff member's photo.
- Counsellor mobile (10-digit) set in Admin > Counsellor photos, or the staff profile form. Shown on the dashboard and report with WhatsApp/Call buttons. Alternate numbers: 8448835109 (WhatsApp), 8556840001.

## Build 26 - knowledge bank and live exam check
- `knowledge/`: UG Entrance Guide (Jun 2026), NMIMS 2027, IPMAT compendium, commerce map, law, IBC and Ivy files as text, with SOURCES.md. Exam lists are built from these.
- Every career now maps to the exams the guide lists (Marketing and the other BBA-type careers get IPMAT, JIPMAT, NPAT, SET, IPU CET, UGAT, Christ and CUET). Careers the guide does not cover (Merchant Navy, Forensic) say "not yet verified" instead of guessing.
- NPAT carries the 2027 dates (NMIMS sheet, official site checked 16 Dec 2026).
- Live check: `src/utils/examWatch.js` visits every official exam page daily, records the dates on it, flags changes. Admin: Library > Exam site checks. Students see a flag beside any exam whose official page dates changed. Table `exam_watch` (already created in Neon). Set EXAM_WATCH_OFF to stop the daily run.
- Library > Counsellor photos and mobiles is now reachable (it had no tab).
- Toolbox (new admin tab for counsellors and admins): Search (keyword search over the knowledge bank, exams, careers and Career Library facts, resources, EduWatch; no AI), Quick links (Career library, boosters, India admissions, Study abroad, Overseas MBBS, official sites, every exam), All resources (student and team files, read-only), Exam site checks, and for admins Counsellor photos and mobiles.

## Build 27 (staff access, Toolbox, search)
- Toolbox sits right of Leads. Tabs: Search, Quick links, All resources. Exam site checks removed (the daily check is off unless EXAM_WATCH_ON is set).
- Counsellor photos and mobiles moved to the Staff tab (admins only).
- Staff tab: Reset password (temporary password shown once), Block / Unblock. Blocking logs the person out at once and moves all their leads to Sahil. Unblocking restores the login only. Sahil and Vibhuti cannot be blocked; nobody can block themselves.
- Every staff member has a Change password button in the header.
- Added leads show "Self-assigned" to admins when the creator and the counsellor are the same person.
- Search rewritten: subject-aware, groups answers (entrance routes, careers, guide pages, resources), no unrelated pages.
- New file: src/utils/staffAccess.js. New test: test/staff.test.js.
