-- NavaSetu Teacher Wellness Assessment Platform - Database Schema (Pilot Rebuild)
-- PostgreSQL 13+
-- Source of truth: matches navasetu_report_reference_v2_FIXED.html question bank,
-- scoring, and report tiers, plus the B2C/B2B business rules agreed for the pilot.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =========================================================================
-- USERS  (also serves as the central CRM / lead table — never deleted on
-- school archive; only the school link + assessment/report rows move out)
-- =========================================================================
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255), -- NULL until a B2B teacher sets a password / registers
  full_name VARCHAR(255) NOT NULL,
  phone_number VARCHAR(20),
  pincode VARCHAR(10), -- collected at registration, used to auto-fill city/state
  city VARCHAR(100),
  state VARCHAR(100),
  wants_career_counselling BOOLEAN DEFAULT false, -- opted in via a free-test lead-gen touchpoint (SSB teaser)
  role VARCHAR(50) DEFAULT 'individual', -- individual, teacher, platform_admin
  client_type VARCHAR(20) DEFAULT 'b2c', -- b2c, b2b
  status VARCHAR(50) DEFAULT 'active', -- active, inactive
  last_login TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT valid_role CHECK (role IN ('individual', 'teacher', 'platform_admin')),
  CONSTRAINT valid_client_type CHECK (client_type IN ('b2c', 'b2b'))
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- Demographics captured once at first login, reused on every later visit
CREATE TABLE IF NOT EXISTS user_demographics (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  age INT,
  location VARCHAR(255),
  institution VARCHAR(255),
  institution_type VARCHAR(100),
  experience_years INT,
  subject VARCHAR(255),
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =========================================================================
-- SCHOOLS (B2B "school blocks" — NavaSetu admins only, schools never get
-- portal admin access; payment happens outside the portal entirely)
-- =========================================================================
CREATE TABLE IF NOT EXISTS schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  district VARCHAR(255),
  state VARCHAR(255),
  country VARCHAR(255) DEFAULT 'India',
  school_type VARCHAR(100),
  contact_name VARCHAR(255),
  contact_email VARCHAR(255),
  contact_phone VARCHAR(20),
  created_by UUID REFERENCES users(id), -- NavaSetu admin who created the block
  school_code VARCHAR(20) UNIQUE, -- short code given to teachers so they can self-identify without the shared link
  status VARCHAR(50) DEFAULT 'active', -- active, archived
  archived_at TIMESTAMP,
  archive_path VARCHAR(500), -- where the exported package was written on archive
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_schools_status ON schools(status);

-- Teacher roster per school. Uploaded by admin (CSV/Excel/manual) BEFORE the
-- teacher necessarily has a user account. Matched to `users` by email when
-- she takes the assessment (email is the match key). Retakes are disabled
-- by default for B2B teachers; only a NavaSetu admin can flip retake_enabled.
CREATE TABLE IF NOT EXISTS school_teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id), -- NULL until she registers/submits
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  designation VARCHAR(255),
  subject VARCHAR(255),
  invited_at TIMESTAMP, -- last bulk-invite email send time
  matched_at TIMESTAMP, -- when her submission was matched to this roster row
  retake_enabled BOOLEAN DEFAULT FALSE, -- admin override; default is no retakes
  status VARCHAR(50) DEFAULT 'invited', -- invited, in_progress, completed
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unique_school_teacher_email UNIQUE(school_id, email)
);

CREATE INDEX IF NOT EXISTS idx_school_teachers_school_id ON school_teachers(school_id);
CREATE INDEX IF NOT EXISTS idx_school_teachers_email ON school_teachers(email);

-- =========================================================================
-- ASSESSMENTS (one row per attempt; frozen once submitted; a retake is a
-- brand-new row, only creatable when an admin has enabled it)
-- =========================================================================
CREATE TABLE IF NOT EXISTS assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id), -- set for B2B attempts
  school_teacher_id UUID REFERENCES school_teachers(id),
  client_type VARCHAR(20) NOT NULL DEFAULT 'b2c', -- b2c, b2b
  status VARCHAR(50) DEFAULT 'in_progress', -- in_progress, submitted
  responses JSONB DEFAULT '{}'::jsonb, -- draft answers, saved as the teacher progresses
  scores JSONB, -- computed only on submit, from the server-side scoring engine
  submitted BOOLEAN DEFAULT FALSE,
  submitted_at TIMESTAMP,
  retake_of UUID REFERENCES assessments(id), -- points to the prior attempt, if any
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  is_test BOOLEAN NOT NULL DEFAULT FALSE, -- true for "Fill Sample" pilot-demo attempts, never a real candidate
  CONSTRAINT valid_client_type CHECK (client_type IN ('b2c', 'b2b'))
);

CREATE INDEX IF NOT EXISTS idx_assessments_user_id ON assessments(user_id);
CREATE INDEX IF NOT EXISTS idx_assessments_school_id ON assessments(school_id);
CREATE INDEX IF NOT EXISTS idx_assessments_status ON assessments(status);

-- =========================================================================
-- REPORTS (one per plan generated for an assessment; B2B is always Navigate)
-- =========================================================================
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  plan_type VARCHAR(50) NOT NULL, -- discover, explore, navigate
  html_content TEXT, -- server-rendered report HTML (source of truth for viewing/PDF)
  payment_status VARCHAR(50) DEFAULT 'not_required', -- not_required, pending, paid, admin_released
  released_at TIMESTAMP, -- when the report actually became viewable
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  is_test BOOLEAN NOT NULL DEFAULT FALSE, -- inherited from the parent assessment's is_test flag
  CONSTRAINT valid_plan_type CHECK (plan_type IN ('discover', 'explore', 'navigate')),
  CONSTRAINT valid_payment_status CHECK (payment_status IN ('not_required', 'pending', 'paid', 'admin_released'))
);

CREATE INDEX IF NOT EXISTS idx_reports_user_id ON reports(user_id);
CREATE INDEX IF NOT EXISTS idx_reports_assessment_id ON reports(assessment_id);

-- =========================================================================
-- ORDERS (skeletal payment tracking for B2C Explore/Navigate. Razorpay
-- integration is stubbed for the pilot; a NavaSetu admin can also manually
-- mark an order paid and release the report, which is the pilot's real path.)
-- =========================================================================
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  report_id UUID REFERENCES reports(id),
  razorpay_order_id VARCHAR(100),
  razorpay_payment_id VARCHAR(100),
  amount DECIMAL(10,2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'INR',
  plan_type VARCHAR(50) NOT NULL,
  status VARCHAR(50) DEFAULT 'pending', -- pending, paid, admin_released, failed, cancelled
  payment_method VARCHAR(50), -- razorpay, admin_manual
  marked_paid_by UUID REFERENCES users(id), -- admin who manually released it, if applicable
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- =========================================================================
-- CONSULTATIONS (Navigate plan's 1 counselling session)
-- =========================================================================
CREATE TABLE IF NOT EXISTS consultants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES users(id),
  full_name VARCHAR(255),
  specialization VARCHAR(255),
  bio TEXT,
  status VARCHAR(50) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS consultation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  report_id UUID REFERENCES reports(id),
  consultant_id UUID REFERENCES consultants(id),
  preferred_slot TIMESTAMP,
  scheduled_at TIMESTAMP,
  status VARCHAR(50) DEFAULT 'requested', -- requested, scheduled, completed, cancelled
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_consultation_requests_user_id ON consultation_requests(user_id);

-- =========================================================================
-- SCHOOL PROJECT ANALYTICS (aggregate report NavaSetu shows to the school —
-- the school never sees individual teacher reports)
-- =========================================================================
CREATE TABLE IF NOT EXISTS school_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL UNIQUE REFERENCES schools(id) ON DELETE CASCADE,
  total_teachers INT DEFAULT 0,
  completed_assessments INT DEFAULT 0,
  avg_scores JSONB, -- per-parameter and per-dimension averages
  at_risk_count INT DEFAULT 0, -- teachers with any dimension below a concern threshold
  generated_html TEXT, -- the compiled project report shown to NavaSetu admins
  last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =========================================================================
-- AUDIT LOG (admin actions: retake grants, manual payment releases, exports)
-- =========================================================================
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id),
  action VARCHAR(255) NOT NULL,
  entity_type VARCHAR(100),
  entity_id UUID,
  details JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);

-- =========================================================================
-- PLATFORM SETTINGS (singleton row) — NavaSetu logo/crest, used on the
-- frontend header, the admin panel, generated reports, and future tax
-- invoices. Stored as base64 in the DB for the pilot (no object storage
-- configured yet) and served back out via GET /api/settings/logo.
-- =========================================================================
CREATE TABLE IF NOT EXISTS platform_settings (
  id INT PRIMARY KEY DEFAULT 1,
  org_name VARCHAR(255) DEFAULT 'NavaSetu Initiatives',
  logo_data TEXT, -- base64-encoded image data, NULL until an admin uploads one
  logo_mime VARCHAR(50), -- e.g. image/png
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT single_row CHECK (id = 1)
);

INSERT INTO platform_settings (id, org_name) VALUES (1, 'NavaSetu Initiatives')
ON CONFLICT (id) DO NOTHING;

-- =========================================================================
-- SEED: one NavaSetu platform admin
-- Password below is a bcrypt hash of "NavaSetu@2026" — CHANGE THIS after first login
-- (there's no self-service password change UI yet; ask to have it added, or
-- update password_hash directly via SQL with a freshly generated bcrypt hash).
-- =========================================================================
INSERT INTO users (email, password_hash, full_name, role, client_type, status)
VALUES ('navasetuinitiatives@gmail.com', '$2a$10$P0suKczb13U9qOUMRjeocu6yt3m0j6cNPL.isC2pZQRJIWekxZgZC', 'NavaSetu Admin', 'platform_admin', 'b2c', 'active')
ON CONFLICT (email) DO NOTHING;

-- =========================================================================
-- CAREER DISCOVERY (free Class VIII-XII student activity). Fully separate
-- cd_* tables: nothing here touches the teacher-wellness or SSB tables.
-- School activity: students enter with school code + class/section/roll,
-- results are held until staff approve them, schools only ever receive an
-- anonymous aggregate report. Parent contacts land in cd_leads (never shown
-- to the school); counsellors see only leads assigned to them.
-- =========================================================================
CREATE TABLE IF NOT EXISTS cd_schools (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  city TEXT,
  headcount JSONB NOT NULL DEFAULT '{}',
  is_open BOOLEAN NOT NULL DEFAULT false,
  consent_by TEXT,
  consent_at TIMESTAMP,
  consent_note TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS cd_submissions (
  id BIGSERIAL PRIMARY KEY,
  school_id INTEGER NOT NULL REFERENCES cd_schools(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  class_label TEXT NOT NULL,
  section TEXT NOT NULL,
  roll_no TEXT NOT NULL,
  stream TEXT NOT NULL DEFAULT '',
  result_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  released_at TIMESTAMP,
  answers JSONB NOT NULL,
  scores JSONB NOT NULL,
  top_areas JSONB NOT NULL,
  flags JSONB NOT NULL DEFAULT '[]',
  duration_sec INTEGER,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (school_id, class_label, section, roll_no),
  UNIQUE (school_id, result_code)
);

CREATE INDEX IF NOT EXISTS idx_cd_submissions_school ON cd_submissions (school_id, status);

CREATE TABLE IF NOT EXISTS cd_leads (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  source TEXT NOT NULL,
  school_id INTEGER,
  contact_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT,
  student_name TEXT,
  class_label TEXT,
  stream TEXT,
  top_areas JSONB NOT NULL DEFAULT '[]',
  consent_at TIMESTAMP,
  status TEXT NOT NULL DEFAULT 'new',
  note TEXT,
  assigned_to UUID REFERENCES users(id) ON DELETE SET NULL
);

-- Learning Curve: keep the student's answers with the lead so staff can open the report
ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS answers JSONB;

ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS school_name TEXT;
ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_title TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_photo TEXT;
CREATE TABLE IF NOT EXISTS cd_updates (id SERIAL PRIMARY KEY, category TEXT NOT NULL DEFAULT 'Career', title TEXT NOT NULL, link TEXT, published BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);

-- Detailed (paid) career report layer
CREATE TABLE IF NOT EXISTS cd_codes (
  id SERIAL PRIMARY KEY, code TEXT UNIQUE NOT NULL, school_id INTEGER, school_name TEXT, class_label TEXT, section TEXT,
  batch TEXT, note TEXT, status TEXT NOT NULL DEFAULT 'issued', issued_by UUID, used_by_lead BIGINT, redeemed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS cd_detailed (
  id SERIAL PRIMARY KEY, lead_id BIGINT NOT NULL, user_id UUID, code_id INTEGER, band TEXT NOT NULL, stream TEXT,
  answers JSONB, result JSONB, status TEXT NOT NULL DEFAULT 'draft', counsellor_note TEXT, favourite TEXT,
  submitted_at TIMESTAMP, reviewed_by UUID, reviewed_at TIMESTAMP, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS cd_detailed_lead_uq ON cd_detailed(lead_id);
ALTER TABLE cd_codes ADD COLUMN IF NOT EXISTS max_uses INTEGER NOT NULL DEFAULT 1;
ALTER TABLE cd_codes ADD COLUMN IF NOT EXISTS uses INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS cd_career_cache (name TEXT PRIMARY KEY, data JSONB NOT NULL, fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE cd_codes ADD COLUMN IF NOT EXISTS plan_key TEXT;
ALTER TABLE cd_detailed ADD COLUMN IF NOT EXISTS plan_key TEXT;
ALTER TABLE cd_detailed ADD COLUMN IF NOT EXISTS stages JSONB;
CREATE TABLE IF NOT EXISTS cd_settings (key TEXT PRIMARY KEY, value TEXT);
ALTER TABLE schools ADD COLUMN IF NOT EXISTS assigned_to UUID;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS lead_status TEXT DEFAULT 'fresh_lead';

CREATE TABLE IF NOT EXISTS cd_files (key TEXT PRIMARY KEY, name TEXT, mime TEXT, data TEXT, updated_at TIMESTAMP DEFAULT now());
CREATE TABLE IF NOT EXISTS lead_comms (id SERIAL PRIMARY KEY, lead_key TEXT NOT NULL, type TEXT NOT NULL, direction TEXT, summary TEXT, body TEXT, created_by UUID, created_by_name TEXT, created_at TIMESTAMP DEFAULT now());
CREATE TABLE IF NOT EXISTS lead_events (id SERIAL PRIMARY KEY, lead_key TEXT NOT NULL, title TEXT NOT NULL, starts_at TIMESTAMP NOT NULL, notes TEXT, created_by UUID, created_by_name TEXT, created_at TIMESTAMP DEFAULT now());
CREATE TABLE IF NOT EXISTS lead_meta (lead_key TEXT PRIMARY KEY, plan_key TEXT, note TEXT, updated_at TIMESTAMP DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_lead_comms_key ON lead_comms (lead_key);
CREATE INDEX IF NOT EXISTS idx_lead_events_key ON lead_events (lead_key);

CREATE TABLE IF NOT EXISTS password_resets (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL,
  code_hash TEXT NOT NULL,
  created_by UUID,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_password_resets_hash ON password_resets(code_hash);
ALTER TABLE password_resets ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE password_resets ADD COLUMN IF NOT EXISTS lead_id BIGINT;

-- Resources (PDFs the team uploads for students) and per-student notification state
CREATE TABLE IF NOT EXISTS cd_resources (id SERIAL PRIMARY KEY, title TEXT NOT NULL, description TEXT, file_name TEXT, size_bytes INTEGER, data TEXT, published BOOLEAN NOT NULL DEFAULT true, created_by UUID, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS cd_resource_seen (user_id UUID NOT NULL, resource_id INTEGER NOT NULL, seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, resource_id));
CREATE TABLE IF NOT EXISTS cd_notif_state (user_id UUID PRIMARY KEY, read_at TIMESTAMP, read_keys TEXT DEFAULT '');

-- Final 18: counsellor-only (team) resources, WhatsApp message templates, school leads
ALTER TABLE cd_resources ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'all';
ALTER TABLE cd_resources ADD COLUMN IF NOT EXISTS mime TEXT;
CREATE TABLE IF NOT EXISTS cd_templates (id SERIAL PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'parent', class_group TEXT NOT NULL DEFAULT 'all', body TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 100, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS cd_school_leads (
  id SERIAL PRIMARY KEY, school TEXT NOT NULL, city TEXT, state TEXT, board TEXT, contact_name TEXT, designation TEXT, phone TEXT, whatsapp TEXT, email TEXT,
  status TEXT NOT NULL DEFAULT 'new', next_follow_up TEXT, assigned_to UUID, source TEXT, note TEXT, school_id INTEGER, created_by UUID,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS cd_school_lead_log (id SERIAL PRIMARY KEY, lead_id INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'note', text TEXT NOT NULL, by_name TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);

-- ===== Build 19: Student ID, School plan and upgrades, access lifecycle, transactions =====
ALTER TABLE cd_schools ADD COLUMN IF NOT EXISTS fee_per_student INTEGER;
ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS student_code TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS cd_leads_student_code_uq ON cd_leads(student_code);
ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS reg_class TEXT;
ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS access_closed_at TIMESTAMP;
ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS access_until TEXT;
ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS retention_hold BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMP;
ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS dormant_at TIMESTAMP;
ALTER TABLE cd_leads ADD COLUMN IF NOT EXISTS purged_at TIMESTAMP;
UPDATE cd_leads SET reg_class = class_label WHERE reg_class IS NULL;
CREATE TABLE IF NOT EXISTS cd_id_seq (prefix TEXT PRIMARY KEY, last INTEGER NOT NULL DEFAULT 0);
ALTER TABLE cd_detailed ADD COLUMN IF NOT EXISTS plan_activated_at TIMESTAMP;
ALTER TABLE cd_detailed ADD COLUMN IF NOT EXISTS stages JSONB;
CREATE TABLE IF NOT EXISTS cd_plan_prices (plan_key TEXT PRIMARY KEY, price INTEGER NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS cd_transactions (
  id SERIAL PRIMARY KEY, txn_date TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'plan', lead_id BIGINT, school_id INTEGER, plan_key TEXT,
  amount INTEGER NOT NULL, mode TEXT, reference TEXT, jv_no TEXT, invoice_no TEXT, note TEXT,
  file_name TEXT, file_mime TEXT, file_data TEXT, recorded_by UUID, recorded_by_name TEXT, upgrade_id INTEGER, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS cd_txn_lead ON cd_transactions(lead_id);
CREATE INDEX IF NOT EXISTS cd_txn_school ON cd_transactions(school_id);
CREATE TABLE IF NOT EXISTS cd_upgrades (
  id SERIAL PRIMARY KEY, detailed_id INTEGER NOT NULL, lead_id BIGINT NOT NULL, from_plan TEXT, to_plan TEXT NOT NULL, list_price INTEGER, credit INTEGER, amount_due INTEGER,
  by_name TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS cd_archive (lead_id BIGINT PRIMARY KEY, payload TEXT NOT NULL, archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS cd_purge_log (id SERIAL PRIMARY KEY, lead_id BIGINT, student_code TEXT, kind TEXT, at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE cd_school_leads ADD COLUMN IF NOT EXISTS contacts JSONB NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS cd_price_items (id SERIAL PRIMARY KEY, name TEXT NOT NULL, applies TEXT, price INTEGER NOT NULL, note TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);

-- Safety copy of detailed-report results taken before Build 22 (working style). Already applied in Neon.
CREATE TABLE IF NOT EXISTS cd_detailed_result_backup (id SERIAL PRIMARY KEY, detailed_id BIGINT NOT NULL, result JSONB, reason TEXT, backed_up_at TIMESTAMPTZ DEFAULT now());

-- ===== Build 23: NS CRM features (lead categories, extra contacts, timeline, staff chat) =====
-- Leads imported from NS CRM. Key prefix "m:". Original NS CRM status and owner are kept as text.
CREATE TABLE IF NOT EXISTS crm_leads (
  id SERIAL PRIMARY KEY, legacy_id INTEGER, lead_type TEXT NOT NULL DEFAULT 'Individual', lead_category TEXT, name TEXT NOT NULL, contact_person TEXT, designation TEXT,
  mobile TEXT, email TEXT, location TEXT, school TEXT, notes TEXT, status TEXT NOT NULL DEFAULT 'identified', crm_status TEXT, priority TEXT, legacy_owner TEXT,
  assigned_to UUID, source TEXT, created_by UUID, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_leads_legacy ON crm_leads (legacy_id) WHERE legacy_id IS NOT NULL;
-- Works for every kind of lead (lead_key is u:/c:/s:/m:)
CREATE TABLE IF NOT EXISTS lead_contacts (id SERIAL PRIMARY KEY, lead_key TEXT NOT NULL, name TEXT NOT NULL, designation TEXT, phone TEXT, email TEXT, created_at TIMESTAMP DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_lead_contacts_key ON lead_contacts (lead_key);
CREATE TABLE IF NOT EXISTS lead_timeline (id SERIAL PRIMARY KEY, lead_key TEXT NOT NULL, kind TEXT NOT NULL, from_value TEXT, to_value TEXT, text TEXT, by_name TEXT, created_at TIMESTAMP DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_lead_timeline_key ON lead_timeline (lead_key);
ALTER TABLE lead_meta ADD COLUMN IF NOT EXISTS priority TEXT;
ALTER TABLE lead_meta ADD COLUMN IF NOT EXISTS subcategory TEXT;
-- Staff chat. Admins write to anyone, counsellors to admins only. A conversation is visible only to its participants.
CREATE TABLE IF NOT EXISTS chat_conversations (id SERIAL PRIMARY KEY, lead_key TEXT, kind TEXT NOT NULL DEFAULT 'direct', created_by UUID, broadcast_group TEXT, created_at TIMESTAMP DEFAULT now(), last_message_at TIMESTAMP DEFAULT now());
CREATE TABLE IF NOT EXISTS chat_participants (conversation_id INTEGER NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE, user_id UUID NOT NULL, last_read_at TIMESTAMP, cleared_at TIMESTAMP, joined_at TIMESTAMP DEFAULT now(), PRIMARY KEY (conversation_id, user_id));
CREATE TABLE IF NOT EXISTS chat_messages (id SERIAL PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE, sender_id UUID NOT NULL, body TEXT NOT NULL, created_at TIMESTAMP DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_chat_msg_conv ON chat_messages (conversation_id, id);
CREATE INDEX IF NOT EXISTS idx_chat_part_user ON chat_participants (user_id);

-- Client IDs issued from a lead for the assessment dashboard (linking to the dashboard comes later)
CREATE TABLE IF NOT EXISTS lead_assessment_ids (id SERIAL PRIMARY KEY, lead_key TEXT NOT NULL, client_id TEXT NOT NULL UNIQUE, stage_code TEXT NOT NULL, stage_label TEXT, status TEXT NOT NULL DEFAULT 'ID issued', issued_by_name TEXT, created_at TIMESTAMP DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_lead_assess_key ON lead_assessment_ids (lead_key);

-- Live check of official exam websites (see src/utils/examWatch.js)
CREATE TABLE IF NOT EXISTS exam_watch (
  exam_id TEXT PRIMARY KEY, name TEXT, url TEXT, status INTEGER, ok BOOLEAN DEFAULT false, title TEXT,
  text_hash TEXT, date_sig TEXT, dates TEXT, max_year INTEGER, checked_at TIMESTAMP, changed_at TIMESTAMP,
  review_status TEXT NOT NULL DEFAULT 'ok', reviewed_at TIMESTAMP, reviewed_by TEXT, note TEXT
);
