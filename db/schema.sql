-- DataFronteira CMS — MySQL / MariaDB schema.
-- Safe to re-run: every statement is CREATE ... IF NOT EXISTS.
-- Apply with: bun scripts/migrate.ts

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(320) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  display_name VARCHAR(200) NULL,
  role ENUM('admin','editor','author') NOT NULL DEFAULT 'author',
  active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Session tokens are stored hashed (sha256); the raw token only lives in the user's cookie.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip VARCHAR(64) NULL,
  user_agent VARCHAR(400) NULL,
  KEY sessions_user (user_id),
  CONSTRAINT sessions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT password_resets_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Brute-force protection for the login form.
CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  k VARCHAR(400) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY login_attempts_k (k, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_settings (
  k VARCHAR(100) NOT NULL PRIMARY KEY,
  v LONGTEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Block-based pages. `blocks` is a JSON array of { id, type, hidden, props }.
CREATE TABLE IF NOT EXISTS pages (
  id CHAR(36) NOT NULL PRIMARY KEY,
  slug VARCHAR(200) NOT NULL,
  title VARCHAR(300) NOT NULL,
  meta_description TEXT NULL,
  og_image VARCHAR(1000) NULL,
  blocks LONGTEXT NOT NULL,
  published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by CHAR(36) NULL,
  UNIQUE KEY pages_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Snapshot history so editors can undo a bad save.
CREATE TABLE IF NOT EXISTS revisions (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  entity VARCHAR(50) NOT NULL,
  entity_id CHAR(36) NOT NULL,
  data LONGTEXT NOT NULL,
  user_id CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY revisions_entity (entity, entity_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blog_posts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  slug VARCHAR(250) NOT NULL,
  title VARCHAR(400) NOT NULL,
  excerpt TEXT NULL,
  content LONGTEXT NOT NULL,
  cover_image VARCHAR(1000) NULL,
  author_id CHAR(36) NULL,
  author_name VARCHAR(200) NULL,
  tags TEXT NULL,
  published TINYINT(1) NOT NULL DEFAULT 0,
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY blog_posts_slug (slug),
  KEY blog_posts_pub (published, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS documents (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(400) NOT NULL,
  description TEXT NULL,
  category VARCHAR(200) NULL,
  file_url VARCHAR(1000) NOT NULL,
  file_size BIGINT NULL,
  mime_type VARCHAR(200) NULL,
  year INT NULL,
  tags TEXT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY documents_cat (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS publications (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(400) NOT NULL,
  authors VARCHAR(500) NULL,
  abstract TEXT NULL,
  year INT NULL,
  category VARCHAR(200) NULL,
  cover_image VARCHAR(1000) NULL,
  file_url VARCHAR(1000) NULL,
  external_url VARCHAR(1000) NULL,
  published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(400) NOT NULL,
  slug VARCHAR(250) NOT NULL,
  description TEXT NULL,
  cover_image VARCHAR(1000) NULL,
  location VARCHAR(300) NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NULL,
  registration_url VARCHAR(1000) NULL,
  recording_url VARCHAR(1000) NULL,
  slides_url VARCHAR(1000) NULL,
  published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY events_slug (slug),
  KEY events_starts (starts_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS team_members (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  role VARCHAR(200) NULL,
  bio TEXT NULL,
  photo VARCHAR(1000) NULL,
  linkedin VARCHAR(1000) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS partners (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  logo VARCHAR(1000) NULL,
  url VARCHAR(1000) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media (
  id CHAR(36) NOT NULL PRIMARY KEY,
  file_path VARCHAR(600) NOT NULL,
  file_url VARCHAR(1000) NOT NULL,
  original_name VARCHAR(400) NULL,
  alt VARCHAR(500) NULL,
  mime_type VARCHAR(200) NULL,
  file_size BIGINT NULL,
  uploaded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY media_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_messages (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  email VARCHAR(320) NOT NULL,
  subject VARCHAR(300) NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS members (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  email VARCHAR(320) NOT NULL,
  phone VARCHAR(40) NULL,
  organization VARCHAR(200) NULL,
  role VARCHAR(200) NULL,
  state VARCHAR(100) NULL,
  motivation TEXT NULL,
  approved TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id CHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(320) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY newsletter_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- v2 additions (safe to re-run)

-- Trash: deleted items keep a timestamp and are purged automatically after 30 days.
ALTER TABLE pages ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL;
ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL;
ALTER TABLE publications ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL;
ALTER TABLE partners ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL;

-- Two-step login (TOTP authenticator apps).
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret VARCHAR(64) NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step BIGINT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_codes TEXT NULL;

-- Newsletter unsubscribe support.
ALTER TABLE newsletter_subscribers ADD COLUMN IF NOT EXISTS unsub_token CHAR(32) NULL;
ALTER TABLE newsletter_subscribers ADD COLUMN IF NOT EXISTS unsubscribed_at DATETIME NULL;

-- Old web addresses that should forward somewhere else (checked only when a page isn't found).
CREATE TABLE IF NOT EXISTS redirects (
  id CHAR(36) NOT NULL PRIMARY KEY,
  from_path VARCHAR(500) NOT NULL,
  to_url VARCHAR(1000) NOT NULL,
  code SMALLINT NOT NULL DEFAULT 301,
  hits INT NOT NULL DEFAULT 0,
  last_hit_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY redirects_from (from_path)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Who changed what, and when.
CREATE TABLE IF NOT EXISTS activity_log (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) NULL,
  user_label VARCHAR(320) NULL,
  action VARCHAR(40) NOT NULL,
  entity VARCHAR(50) NULL,
  entity_id VARCHAR(64) NULL,
  label VARCHAR(400) NULL,
  ip VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY activity_created (created_at),
  KEY activity_user (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS newsletter_campaigns (
  id CHAR(36) NOT NULL PRIMARY KEY,
  subject VARCHAR(300) NOT NULL,
  html LONGTEXT NOT NULL,
  status ENUM('draft','sending','sent','cancelled') NOT NULL DEFAULT 'draft',
  total INT NOT NULL DEFAULT 0,
  sent INT NOT NULL DEFAULT 0,
  failed INT NOT NULL DEFAULT 0,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  started_at DATETIME NULL,
  finished_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS newsletter_queue (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  campaign_id CHAR(36) NOT NULL,
  email VARCHAR(320) NOT NULL,
  token CHAR(32) NOT NULL,
  status ENUM('pending','sent','failed') NOT NULL DEFAULT 'pending',
  error VARCHAR(300) NULL,
  sent_at DATETIME NULL,
  KEY queue_campaign (campaign_id, status),
  KEY queue_sent (status, sent_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- v3 security (safe to re-run)
-- Newsletter double opt-in: new sign-ups get a confirm link by email and only receive
-- newsletters once they click it. Rows that existed before this (no confirm_token) count as confirmed.
ALTER TABLE newsletter_subscribers ADD COLUMN IF NOT EXISTS confirmed_at DATETIME NULL;
ALTER TABLE newsletter_subscribers ADD COLUMN IF NOT EXISTS confirm_token CHAR(32) NULL;
ALTER TABLE newsletter_subscribers ADD COLUMN IF NOT EXISTS confirm_sent_at DATETIME NULL;
UPDATE newsletter_subscribers SET confirmed_at = created_at WHERE confirmed_at IS NULL AND confirm_token IS NULL;
-- 2-step secrets are stored encrypted now, which needs more room.
ALTER TABLE users MODIFY COLUMN totp_secret VARCHAR(255) NULL;

-- ---------------------------------------------------------------- DataFronteira
ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS category VARCHAR(100) NULL;

-- Private server-side state (Google Drive connection, backup/alert status, security policy).
-- Never sent to the browser as a whole; secrets inside are encrypted with SESSION_SECRET.
CREATE TABLE IF NOT EXISTS system_state (
  k VARCHAR(100) NOT NULL PRIMARY KEY,
  v LONGTEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Browsers each staff member has signed in from (for "new sign-in" alert emails).
CREATE TABLE IF NOT EXISTS known_devices (
  user_id CHAR(36) NOT NULL,
  device_hash CHAR(64) NOT NULL,
  ip VARCHAR(64) NULL,
  user_agent VARCHAR(400) NULL,
  first_seen DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, device_hash),
  CONSTRAINT known_devices_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Server errors (HTTP 5xx), so the hourly health check can warn the admins.
CREATE TABLE IF NOT EXISTS server_errors (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  path VARCHAR(500) NOT NULL,
  status SMALLINT NOT NULL,
  message VARCHAR(500) NULL,
  KEY server_errors_at (at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Visitor statistics (no cookies, no IP addresses: only daily counts per page / referring site / file).
CREATE TABLE IF NOT EXISTS stats_daily (
  day DATE NOT NULL,
  kind ENUM('view','referrer','download') NOT NULL,
  item VARCHAR(500) NOT NULL,
  n INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, item),
  KEY stats_kind_day (kind, day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Addresses visitors tried that don't exist (Admin → Redirects shows them with a "Create redirect" button).
CREATE TABLE IF NOT EXISTS not_found_log (
  path VARCHAR(500) NOT NULL PRIMARY KEY,
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  referrer VARCHAR(500) NULL,
  first_seen DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Inbox workflow
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS status ENUM('new','in_progress','replied','closed') NOT NULL DEFAULT 'new';
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS notes TEXT NULL;
UPDATE contact_messages SET status = 'in_progress' WHERE is_read = 1 AND status = 'new';
CREATE TABLE IF NOT EXISTS message_replies (
  id CHAR(36) NOT NULL PRIMARY KEY,
  message_id CHAR(36) NOT NULL,
  user_id CHAR(36) NULL,
  user_name VARCHAR(200) NULL,
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY message_replies_msg (message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Author profiles, first-login checklist, review requests
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS photo VARCHAR(1000) NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title VARCHAR(200) NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS checklist_dismissed TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS review_requested_at DATETIME NULL;

-- ---------------------------------------------------------------- Growth: leads, bookings, case studies, resources, webinars, careers
-- Leads: any message can be tracked as a sales lead through these stages.
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS lead_stage ENUM('new','contacted','proposal','won','lost') NULL;
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS company VARCHAR(200) NULL;
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS lead_value VARCHAR(60) NULL;
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS follow_up_on DATE NULL;
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS source VARCHAR(60) NULL;

-- Resources that ask for a name + email before downloading.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS gated TINYINT(1) NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS resource_leads (
  id CHAR(36) NOT NULL PRIMARY KEY,
  document_id CHAR(36) NOT NULL,
  name VARCHAR(200) NOT NULL,
  email VARCHAR(320) NOT NULL,
  company VARCHAR(200) NULL,
  subscribed TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY resource_leads_doc (document_id),
  KEY resource_leads_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Webinar / event registration on the website (with reminders and attendance certificates).
ALTER TABLE events ADD COLUMN IF NOT EXISTS rsvp TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE events ADD COLUMN IF NOT EXISTS capacity INT NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS join_url VARCHAR(1000) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS certificates TINYINT(1) NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS event_registrations (
  id CHAR(36) NOT NULL PRIMARY KEY,
  event_id CHAR(36) NOT NULL,
  name VARCHAR(200) NOT NULL,
  email VARCHAR(320) NOT NULL,
  organization VARCHAR(200) NULL,
  token CHAR(32) NOT NULL,
  attended TINYINT(1) NOT NULL DEFAULT 0,
  cancelled_at DATETIME NULL,
  reminded_day DATETIME NULL,
  reminded_hour DATETIME NULL,
  certificate_sent_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY event_reg_email (event_id, email),
  UNIQUE KEY event_reg_token (token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Case studies (public pages at /case-studies).
CREATE TABLE IF NOT EXISTS case_studies (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(400) NOT NULL,
  slug VARCHAR(250) NOT NULL,
  client VARCHAR(200) NULL,
  industry VARCHAR(200) NULL,
  cover_image VARCHAR(1000) NULL,
  summary TEXT NULL,
  challenge MEDIUMTEXT NULL,
  solution MEDIUMTEXT NULL,
  results MEDIUMTEXT NULL,
  metrics TEXT NULL,
  quote TEXT NULL,
  quote_author VARCHAR(300) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY case_studies_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Careers: job openings and applications (CVs are stored privately, outside the public uploads folder).
CREATE TABLE IF NOT EXISTS jobs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(400) NOT NULL,
  slug VARCHAR(250) NOT NULL,
  department VARCHAR(200) NULL,
  location VARCHAR(200) NULL,
  employment_type VARCHAR(100) NULL,
  summary TEXT NULL,
  description MEDIUMTEXT NULL,
  apply_by DATETIME NULL,
  sort_order INT NOT NULL DEFAULT 0,
  published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY jobs_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS job_applications (
  id CHAR(36) NOT NULL PRIMARY KEY,
  job_id CHAR(36) NOT NULL,
  name VARCHAR(200) NOT NULL,
  email VARCHAR(320) NOT NULL,
  phone VARCHAR(40) NULL,
  linkedin VARCHAR(500) NULL,
  cover_letter TEXT NULL,
  cv_file VARCHAR(300) NULL,
  cv_name VARCHAR(300) NULL,
  status ENUM('new','shortlisted','interview','offer','hired','rejected') NOT NULL DEFAULT 'new',
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY job_app_job (job_id),
  KEY job_app_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sign-up lists (waitlists, interest lists) collected by the "Sign-up list" page section.
CREATE TABLE IF NOT EXISTS signups (
  id CHAR(36) NOT NULL PRIMARY KEY,
  list VARCHAR(100) NOT NULL,
  name VARCHAR(200) NOT NULL,
  email VARCHAR(320) NOT NULL,
  organization VARCHAR(200) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY signups_list_email (list, email),
  KEY signups_list (list)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Public newsletter archive: each sent newsletter can be shown on the website.
ALTER TABLE newsletter_campaigns ADD COLUMN IF NOT EXISTS in_archive TINYINT(1) NOT NULL DEFAULT 0;

-- Citations on publications.
ALTER TABLE publications ADD COLUMN IF NOT EXISTS journal VARCHAR(300) NULL;
ALTER TABLE publications ADD COLUMN IF NOT EXISTS doi VARCHAR(200) NULL;

-- One-time: create a /book page (only once; if it is deleted later it is not recreated).
INSERT INTO pages (id, slug, title, meta_description, blocks, published)
SELECT UUID(), 'book', 'Book a call', 'Pick a time for a free consultation with the DataFronteira team.',
  '[{"id":"bookhero1","type":"pageHero","props":{"badge":"Free consultation","badgeIcon":"Calendar","title":"Book a","highlight":"Call","text":"Pick a time that suits you for a free 30-minute conversation about your data.","align":"center"}},{"id":"bookcal01","type":"booking","props":{"title":"","highlight":"","text":"","url":"","height":720,"background":"plain"}}]',
  1
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM system_state WHERE k = 'seed_book_page') AND NOT EXISTS (SELECT 1 FROM pages WHERE slug = 'book');
INSERT IGNORE INTO system_state (k, v) VALUES ('seed_book_page', '"1"');

-- Media coverage / "In the news": links to newspaper, TV, radio and online articles about the organisation.
CREATE TABLE IF NOT EXISTS press_links (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(400) NOT NULL,
  outlet VARCHAR(200) NULL,
  url VARCHAR(1000) NOT NULL,
  published_on DATETIME NULL,
  excerpt TEXT NULL,
  image VARCHAR(1000) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  KEY press_links_date (published_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A video / podcast / news link shown with a publication or blog post.
ALTER TABLE publications ADD COLUMN IF NOT EXISTS media_url VARCHAR(1000) NULL;
ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS media_url VARCHAR(1000) NULL;
