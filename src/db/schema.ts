import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { relations, sql } from 'drizzle-orm';

export const organizations = sqliteTable('organizations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').default(sql`CURRENT_TIMESTAMP`),
});

// 1. USERS (For Authentication)
export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().default(1).references(() => organizations.id),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name'),
  role: text('role', { enum: ['admin', 'manager', 'tester', 'viewer'] }).notNull().default('admin'),
  status: text('status', { enum: ['active', 'invited', 'disabled'] }).notNull().default('active'),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
}, (table) => ({
  orgIdIdx: index('users_org_id_idx').on(table.orgId),
}));

export const apiKeys = sqliteTable('api_keys', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  keyPrefix: text('key_prefix').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  scopes: text('scopes').notNull().default('["read"]'),
  expiresAt: text('expires_at'),
  lastUsedAt: text('last_used_at'),
  revokedAt: text('revoked_at'),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
}, (table) => ({
  orgIdIdx: index('api_keys_org_id_idx').on(table.orgId),
  prefixIdx: index('api_keys_prefix_idx').on(table.keyPrefix),
  userIdIdx: index('api_keys_user_id_idx').on(table.userId),
}));

// 2. FOLDERS (Supports Nested Folders)
export const folders = sqliteTable('folders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().default(1).references(() => organizations.id),
  name: text('name').notNull(),
  parentId: integer('parent_id').references((): any => folders.id, { onDelete: 'cascade' }),
  projectName: text('project_name').default('Default'),
}, (table) => ({
  parentIdIdx: index('parent_id_idx').on(table.parentId),
  orgIdIdx: index('folders_org_id_idx').on(table.orgId),
}));

// 3. TEST CASES (The Repository)
export const testCases = sqliteTable('test_cases', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().default(1).references(() => organizations.id),
  title: text('title').notNull(),
  description: text('description'),
  preConditions: text('pre_conditions'),
  priority: text('priority', { enum: ['High', 'Medium', 'Low'] }),
  status: text('status').default('Draft'),
  isAutomated: integer('is_automated', { mode: 'boolean' }).default(false),
  visibility: text('visibility', { enum: ['public', 'private'] }).notNull().default('public'),
  folderId: integer('folder_id').references(() => folders.id, { onDelete: 'set null' }),
  authorId: integer('author_id').references(() => users.id),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
}, (table) => ({
  folderIdIdx: index('folder_id_idx').on(table.folderId),
  authorIdIdx: index('author_id_idx').on(table.authorId),
  orgIdIdx: index('test_cases_org_id_idx').on(table.orgId),
  visibilityIdx: index('test_cases_visibility_idx').on(table.orgId, table.visibility),
}));

// 4. TEST CASE STEPS (Multiple steps per case)
export const testCaseSteps = sqliteTable('test_case_steps', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  testCaseId: integer('test_case_id').notNull().references(() => testCases.id, { onDelete: 'cascade' }),
  stepNumber: integer('step_number').notNull(),
  action: text('action').notNull(),
  expectedResult: text('expected_result'),
}, (table) => ({
  testCaseIdIdx: index('test_case_id_idx').on(table.testCaseId),
}));

// 5. TAGS (For filtering)
export const tags = sqliteTable('tags', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().default(1).references(() => organizations.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
}, (table) => ({
  orgNameIdx: uniqueIndex('tags_org_name_idx').on(table.orgId, table.name),
  orgIdIdx: index('tags_org_id_idx').on(table.orgId),
}));

// Junction table to link Tags to Cases
export const testCaseTags = sqliteTable('test_case_tags', {
  testCaseId: integer('test_case_id').notNull().references(() => testCases.id, { onDelete: 'cascade' }),
  tagId: integer('tag_id').notNull().references(() => tags.id, { onDelete: 'cascade' }),
}, (table) => ({
  testCaseIdIdx: index('tc_tag_test_case_id_idx').on(table.testCaseId),
  tagIdIdx: index('tc_tag_tag_id_idx').on(table.tagId),
}));

// 6. TEST SUITES (The Container for a Test Run)
export const testSuites = sqliteTable('test_suites', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().default(1).references(() => organizations.id),
  title: text('title').notNull(),
  description: text('description'),
  status: text('status').default('In Progress'),
  visibility: text('visibility', { enum: ['public', 'private'] }).notNull().default('public'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').default(sql`CURRENT_TIMESTAMP`),
}, (table) => ({
  createdByIdx: index('suite_created_by_idx').on(table.createdBy),
  orgIdIdx: index('test_suites_org_id_idx').on(table.orgId),
}));

// 7. TEST RUN ENTRIES (A specific instance of a test case in a suite)
export const testRunEntries = sqliteTable('test_run_entries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().default(1).references(() => organizations.id),
  testSuiteId: integer('test_suite_id').notNull().references(() => testSuites.id, { onDelete: 'cascade' }),
  testCaseId: integer('test_case_id').notNull().references(() => testCases.id),
  status: text('status').default('Not Run'),
  actualResult: text('actual_result'),
  assignedTo: integer('assigned_to').references(() => users.id),
  executedAt: text('executed_at'),
}, (table) => ({
  testSuiteIdIdx: index('run_test_suite_id_idx').on(table.testSuiteId),
  testCaseIdIdx: index('run_test_case_id_idx').on(table.testCaseId),
  orgIdIdx: index('run_entries_org_id_idx').on(table.orgId),
}));

// 8. TEST RUN STEP RESULTS (Status for individual steps in a run)
export const testRunStepResults = sqliteTable('test_run_step_results', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  testRunEntryId: integer('test_run_entry_id').notNull().references(() => testRunEntries.id, { onDelete: 'cascade' }),
  stepNumber: integer('step_number').notNull(),
  action: text('action'),
  expectedResult: text('expected_result'),
  actualResult: text('actual_result'),
  status: text('status').default('Not Run'),
}, (table) => ({
  testRunEntryIdIdx: index('step_test_run_entry_id_idx').on(table.testRunEntryId),
}));

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  testCases: many(testCases),
  testSuites: many(testSuites),
  assignedTestRuns: many(testRunEntries),
}));

export const foldersRelations = relations(folders, ({ one, many }) => ({
  parent: one(folders, {
    fields: [folders.parentId],
    references: [folders.id],
  }),
  children: many(folders),
  testCases: many(testCases),
}));

export const testCasesRelations = relations(testCases, ({ one, many }) => ({
  folder: one(folders, {
    fields: [testCases.folderId],
    references: [folders.id],
  }),
  author: one(users, {
    fields: [testCases.authorId],
    references: [users.id],
  }),
  steps: many(testCaseSteps),
  tags: many(testCaseTags),
  testRunEntries: many(testRunEntries),
  requirements: many(testCaseRequirements),
}));

export const testCaseStepsRelations = relations(testCaseSteps, ({ one }) => ({
  testCase: one(testCases, {
    fields: [testCaseSteps.testCaseId],
    references: [testCases.id],
  }),
}));

export const tagsRelations = relations(tags, ({ many }) => ({
  testCases: many(testCaseTags),
}));

export const testCaseTagsRelations = relations(testCaseTags, ({ one }) => ({
  testCase: one(testCases, {
    fields: [testCaseTags.testCaseId],
    references: [testCases.id],
  }),
  tag: one(tags, {
    fields: [testCaseTags.tagId],
    references: [tags.id],
  }),
}));

export const testSuitesRelations = relations(testSuites, ({ one, many }) => ({
  creator: one(users, {
    fields: [testSuites.createdBy],
    references: [users.id],
  }),
  entries: many(testRunEntries),
}));

export const testRunEntriesRelations = relations(testRunEntries, ({ one, many }) => ({
  testSuite: one(testSuites, {
    fields: [testRunEntries.testSuiteId],
    references: [testSuites.id],
  }),
  testCase: one(testCases, {
    fields: [testRunEntries.testCaseId],
    references: [testCases.id],
  }),
  assignee: one(users, {
    fields: [testRunEntries.assignedTo],
    references: [users.id],
  }),
  stepResults: many(testRunStepResults),
}));

export const testRunStepResultsRelations = relations(testRunStepResults, ({ one }) => ({
  testRunEntry: one(testRunEntries, {
    fields: [testRunStepResults.testRunEntryId],
    references: [testRunEntries.id],
  }),
}));

// 9. REQUIREMENTS (User Stories / Requirements)
export const requirements = sqliteTable('requirements', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().default(1).references(() => organizations.id, { onDelete: 'cascade' }),
  reqId: text('req_id').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  status: text('status').default('Open'),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
}, (table) => ({
  orgReqIdx: uniqueIndex('requirements_org_req_idx').on(table.orgId, table.reqId),
  orgIdIdx: index('requirements_org_id_idx').on(table.orgId),
}));

// Junction table to handle many-to-many relationship between Test Cases and Requirements
export const testCaseRequirements = sqliteTable('test_case_requirements', {
  testCaseId: integer('test_case_id').notNull().references(() => testCases.id, { onDelete: 'cascade' }),
  requirementId: integer('requirement_id').notNull().references(() => requirements.id, { onDelete: 'cascade' }),
}, (table) => ({
  uniqueIdx: uniqueIndex('tc_req_unique_idx').on(table.testCaseId, table.requirementId),
}));

export const requirementsRelations = relations(requirements, ({ many }) => ({
  testCases: many(testCaseRequirements),
}));

export const testCaseRequirementsRelations = relations(testCaseRequirements, ({ one }) => ({
  testCase: one(testCases, {
    fields: [testCaseRequirements.testCaseId],
    references: [testCases.id],
  }),
  requirement: one(requirements, {
    fields: [testCaseRequirements.requirementId],
    references: [requirements.id],
  }),
}));

export const testPlans = sqliteTable('test_plans', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description'),
  visibility: text('visibility', { enum: ['public', 'private'] }).notNull().default('public'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').default(sql`CURRENT_TIMESTAMP`),
}, (table) => ({
  orgIdIdx: index('test_plans_org_id_idx').on(table.orgId),
  createdByIdx: index('test_plans_created_by_idx').on(table.createdBy),
}));

export const testPlanCases = sqliteTable('test_plan_cases', {
  planId: integer('plan_id').notNull().references(() => testPlans.id, { onDelete: 'cascade' }),
  testCaseId: integer('test_case_id').notNull().references(() => testCases.id, { onDelete: 'cascade' }),
}, (table) => ({
  pk: uniqueIndex('test_plan_cases_pk').on(table.planId, table.testCaseId),
}));

export const testRuns = sqliteTable('test_runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description'),
  suiteId: integer('suite_id').references(() => testSuites.id, { onDelete: 'set null' }),
  planId: integer('plan_id').references(() => testPlans.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('In Progress'),
  visibility: text('visibility', { enum: ['public', 'private'] }).notNull().default('public'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').default(sql`CURRENT_TIMESTAMP`),
}, (table) => ({
  orgIdIdx: index('test_runs_org_id_idx').on(table.orgId),
  suiteIdIdx: index('test_runs_suite_id_idx').on(table.suiteId),
  planIdIdx: index('test_runs_plan_id_idx').on(table.planId),
}));

export const testResults = sqliteTable('test_results', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  testRunId: integer('test_run_id').notNull().references(() => testRuns.id, { onDelete: 'cascade' }),
  testCaseId: integer('test_case_id').notNull().references(() => testCases.id),
  status: text('status', { enum: ['passed', 'failed', 'blocked', 'skipped', 'untested'] }).notNull().default('untested'),
  actualResult: text('actual_result'),
  durationMs: integer('duration_ms'),
  defects: text('defects'),
  visibility: text('visibility', { enum: ['public', 'private'] }).notNull().default('public'),
  executedBy: integer('executed_by').references(() => users.id),
  executedAt: text('executed_at'),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').default(sql`CURRENT_TIMESTAMP`),
}, (table) => ({
  runCaseIdx: uniqueIndex('test_results_run_case_idx').on(table.testRunId, table.testCaseId),
  orgIdIdx: index('test_results_org_id_idx').on(table.orgId),
  runIdIdx: index('test_results_run_id_idx').on(table.testRunId),
}));

export const attachments = sqliteTable('attachments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  resourceType: text('resource_type', {
    enum: ['test_case', 'test_suite', 'test_plan', 'test_run', 'test_result'],
  }).notNull(),
  resourceId: integer('resource_id').notNull(),
  filename: text('filename').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  storageKey: text('storage_key').notNull().unique(),
  visibility: text('visibility', { enum: ['public', 'private'] }).notNull().default('private'),
  uploadedBy: integer('uploaded_by').references(() => users.id),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
}, (table) => ({
  lookupIdx: index('attachments_org_idx').on(table.orgId, table.resourceType, table.resourceId),
}));

export const resourcePermissions = sqliteTable('resource_permissions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orgId: integer('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  resourceType: text('resource_type', {
    enum: ['test_suite', 'test_plan', 'test_case', 'test_run', 'test_result', 'attachment'],
  }).notNull(),
  resourceId: integer('resource_id').notNull(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  permissionLevel: text('permission_level', { enum: ['read', 'write', 'manage'] }).notNull(),
  createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
}, (table) => ({
  uniqueGrant: uniqueIndex('resource_permissions_unique').on(
    table.orgId,
    table.resourceType,
    table.resourceId,
    table.userId,
  ),
  lookupIdx: index('resource_permissions_lookup_idx').on(
    table.orgId,
    table.resourceType,
    table.resourceId,
    table.userId,
  ),
}));


