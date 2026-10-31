-- Enterprise multi-tenancy, RBAC, API keys, plans, runs, results, and attachments.
-- Additive migration: existing rows are assigned to organization 1 and stay public
-- inside that organization so current logins keep their data.

PRAGMA foreign_keys = OFF;

CREATE TABLE IF NOT EXISTS organizations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO organizations (id, name, slug, created_at, updated_at)
SELECT 1, 'Default Organization', 'default', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE id = 1);

-- Users: keep email globally unique so existing sign-in still resolves one account.
-- full_name remains the display name column.
ALTER TABLE users ADD COLUMN org_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'admin' CHECK(role IN ('admin', 'manager', 'tester', 'viewer'));
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'invited', 'disabled'));

UPDATE users SET org_id = 1 WHERE org_id IS NULL;
UPDATE users SET role = 'admin' WHERE role IS NULL OR role = '';
UPDATE users SET status = 'active' WHERE status IS NULL OR status = '';

CREATE INDEX IF NOT EXISTS users_org_id_idx ON users(org_id);

CREATE TABLE IF NOT EXISTS api_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes TEXT NOT NULL DEFAULT '["read"]',
  expires_at TEXT,
  last_used_at TEXT,
  revoked_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS api_keys_org_id_idx ON api_keys(org_id);
CREATE INDEX IF NOT EXISTS api_keys_prefix_idx ON api_keys(key_prefix);
CREATE INDEX IF NOT EXISTS api_keys_user_id_idx ON api_keys(user_id);

-- Folders, requirements, and tags are tenant-scoped. Visibility lives on the
-- resources named in the product model (suites, plans, cases, runs, results, files).
ALTER TABLE folders ADD COLUMN org_id INTEGER NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS folders_org_id_idx ON folders(org_id);

ALTER TABLE test_cases ADD COLUMN org_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE test_cases ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public' CHECK(visibility IN ('public', 'private'));
CREATE INDEX IF NOT EXISTS test_cases_org_id_idx ON test_cases(org_id);
CREATE INDEX IF NOT EXISTS test_cases_visibility_idx ON test_cases(org_id, visibility);

ALTER TABLE test_suites ADD COLUMN org_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE test_suites ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public' CHECK(visibility IN ('public', 'private'));
ALTER TABLE test_suites ADD COLUMN updated_at TEXT;
UPDATE test_suites SET updated_at = CURRENT_TIMESTAMP WHERE updated_at IS NULL;
CREATE INDEX IF NOT EXISTS test_suites_org_id_idx ON test_suites(org_id);

ALTER TABLE test_run_entries ADD COLUMN org_id INTEGER NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS run_entries_org_id_idx ON test_run_entries(org_id);

-- Tags: move uniqueness from global name to (org_id, name) without dropping rows.
CREATE TABLE tags_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL DEFAULT 1 REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  UNIQUE(org_id, name)
);
INSERT INTO tags_v2 (id, org_id, name)
SELECT id, 1, name FROM tags;
DROP TABLE tags;
ALTER TABLE tags_v2 RENAME TO tags;
CREATE INDEX IF NOT EXISTS tags_org_id_idx ON tags(org_id);

-- Requirements: uniqueness becomes (org_id, req_id).
CREATE TABLE requirements_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL DEFAULT 1 REFERENCES organizations(id) ON DELETE CASCADE,
  req_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'Open',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(org_id, req_id)
);
INSERT INTO requirements_v2 (id, org_id, req_id, title, description, status, created_at)
SELECT id, 1, req_id, title, description, status, created_at FROM requirements;
DROP TABLE requirements;
ALTER TABLE requirements_v2 RENAME TO requirements;
CREATE INDEX IF NOT EXISTS requirements_org_id_idx ON requirements(org_id);

CREATE TABLE IF NOT EXISTS test_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK(visibility IN ('public', 'private')),
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS test_plans_org_id_idx ON test_plans(org_id);
CREATE INDEX IF NOT EXISTS test_plans_created_by_idx ON test_plans(created_by);

CREATE TABLE IF NOT EXISTS test_plan_cases (
  plan_id INTEGER NOT NULL REFERENCES test_plans(id) ON DELETE CASCADE,
  test_case_id INTEGER NOT NULL REFERENCES test_cases(id) ON DELETE CASCADE,
  PRIMARY KEY (plan_id, test_case_id)
);

CREATE TABLE IF NOT EXISTS test_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  suite_id INTEGER REFERENCES test_suites(id) ON DELETE SET NULL,
  plan_id INTEGER REFERENCES test_plans(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'In Progress',
  visibility TEXT NOT NULL DEFAULT 'public' CHECK(visibility IN ('public', 'private')),
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS test_runs_org_id_idx ON test_runs(org_id);
CREATE INDEX IF NOT EXISTS test_runs_suite_id_idx ON test_runs(suite_id);
CREATE INDEX IF NOT EXISTS test_runs_plan_id_idx ON test_runs(plan_id);

CREATE TABLE IF NOT EXISTS test_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  test_run_id INTEGER NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
  test_case_id INTEGER NOT NULL REFERENCES test_cases(id),
  status TEXT NOT NULL DEFAULT 'untested' CHECK(status IN ('passed', 'failed', 'blocked', 'skipped', 'untested')),
  actual_result TEXT,
  duration_ms INTEGER,
  defects TEXT,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK(visibility IN ('public', 'private')),
  executed_by INTEGER REFERENCES users(id),
  executed_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(test_run_id, test_case_id)
);

CREATE INDEX IF NOT EXISTS test_results_org_id_idx ON test_results(org_id);
CREATE INDEX IF NOT EXISTS test_results_run_id_idx ON test_results(test_run_id);

CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL CHECK(resource_type IN ('test_case', 'test_suite', 'test_plan', 'test_run', 'test_result')),
  resource_id INTEGER NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK(visibility IN ('public', 'private')),
  uploaded_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS attachments_org_idx ON attachments(org_id, resource_type, resource_id);

CREATE TABLE IF NOT EXISTS resource_permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL CHECK(resource_type IN ('test_suite', 'test_plan', 'test_case', 'test_run', 'test_result', 'attachment')),
  resource_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_level TEXT NOT NULL CHECK(permission_level IN ('read', 'write', 'manage')),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(org_id, resource_type, resource_id, user_id)
);

CREATE INDEX IF NOT EXISTS resource_permissions_lookup_idx
  ON resource_permissions(org_id, resource_type, resource_id, user_id);

-- One default plan per existing organization so the plans UI is not empty.
INSERT INTO test_plans (org_id, title, description, visibility, created_at, updated_at)
SELECT o.id, 'Default Plan', 'Imported from the existing test repository', 'public', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM organizations o
WHERE NOT EXISTS (
  SELECT 1 FROM test_plans p WHERE p.org_id = o.id AND p.title = 'Default Plan'
);

PRAGMA foreign_keys = ON;
