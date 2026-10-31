import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../db';
import {
  attachments,
  resourcePermissions,
  requirements,
  tags,
  testCaseRequirements,
  testCaseSteps,
  testCaseTags,
  testCases,
  testPlanCases,
  testPlans,
  testResults,
  testRunEntries,
  testRunStepResults,
  testRuns,
  testSuites,
  users,
} from '../db/schema';
import { canManage, canRead, canWrite, permissionFor, readableWhere, replaceGrants, type AccessSubject } from '../lib/access';
import type { Bindings, PermissionLevel, ResourceType, ResultStatus, User, Visibility } from '../types';

export class ServiceError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export const visibilitySchema = z.enum(['public', 'private']);
export const grantSchema = z.object({
  userId: z.number().int().positive(),
  permissionLevel: z.enum(['read', 'write', 'manage']),
});
export const grantsSchema = z.array(grantSchema).max(100).optional();

const stepSchema = z.object({
  action: z.string().min(1).max(4000),
  expectedResult: z.string().max(4000).nullable().optional(),
});

export const caseInputSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(8000).nullable().optional(),
  preConditions: z.string().max(8000).nullable().optional(),
  priority: z.enum(['High', 'Medium', 'Low']).optional(),
  status: z.string().max(40).optional(),
  isAutomated: z.boolean().optional(),
  folderId: z.number().int().positive().nullable().optional(),
  visibility: visibilitySchema.optional(),
  steps: z.array(stepSchema).max(100).optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  requirementIds: z.array(z.number().int().positive()).max(50).optional(),
  memberAccess: grantsSchema,
});

export const suiteInputSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(8000).nullable().optional(),
  status: z.string().max(40).optional(),
  visibility: visibilitySchema.optional(),
  testCaseIds: z.array(z.number().int().positive()).min(1).max(500),
  memberAccess: grantsSchema,
});

export const planInputSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(8000).nullable().optional(),
  visibility: visibilitySchema.optional(),
  testCaseIds: z.array(z.number().int().positive()).max(500).optional(),
  memberAccess: grantsSchema,
});

export const runInputSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(8000).nullable().optional(),
  status: z.string().max(40).optional(),
  visibility: visibilitySchema.optional(),
  suiteId: z.number().int().positive().nullable().optional(),
  planId: z.number().int().positive().nullable().optional(),
  testCaseIds: z.array(z.number().int().positive()).max(500).optional(),
  memberAccess: grantsSchema,
});

export const resultInputSchema = z.object({
  runId: z.number().int().positive(),
  testCaseId: z.number().int().positive(),
  status: z.enum(['passed', 'failed', 'blocked', 'skipped', 'untested']),
  actualResult: z.string().max(8000).nullable().optional(),
  durationMs: z.number().int().min(0).max(86_400_000).nullable().optional(),
  defects: z.string().max(8000).nullable().optional(),
});

const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/zip',
]);

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export const attachmentInputSchema = z.object({
  resourceType: z.enum(['test_case', 'test_suite', 'test_plan', 'test_run', 'test_result']),
  resourceId: z.number().int().positive(),
  filename: z.string().min(1).max(200),
  contentType: z.string().min(1).max(120),
  dataBase64: z.string().min(1).optional(),
});

async function ensureMembers(db: Database, orgId: number, grants: Array<{ userId: number; permissionLevel: PermissionLevel }>) {
  if (grants.length === 0) return;
  const ids = [...new Set(grants.map((grant) => grant.userId))];
  const rows = await db.select({ id: users.id }).from(users).where(and(eq(users.orgId, orgId), inArray(users.id, ids)));
  if (rows.length !== ids.length) throw new ServiceError('One or more members are outside this organization', 400);
}

async function applyVisibility(
  db: Database,
  user: User,
  resourceType: ResourceType,
  resourceId: number,
  visibility: Visibility,
  grants: Array<{ userId: number; permissionLevel: PermissionLevel }> | undefined,
) {
  if (visibility === 'public') {
    await replaceGrants(db, user.orgId, resourceType, resourceId, []);
    return;
  }
  await ensureMembers(db, user.orgId, grants ?? []);
  await replaceGrants(db, user.orgId, resourceType, resourceId, grants ?? []);
}

async function ensureCases(db: Database, orgId: number, ids: number[]) {
  if (ids.length === 0) return;
  const unique = [...new Set(ids)];
  const rows = await db.select({ id: testCases.id }).from(testCases).where(and(eq(testCases.orgId, orgId), inArray(testCases.id, unique)));
  if (rows.length !== unique.length) throw new ServiceError('One or more test cases are not in this organization', 400);
}

function subject(row: { id: number; orgId: number; visibility: string; ownerId: number | null }): AccessSubject {
  return {
    id: row.id,
    orgId: row.orgId,
    visibility: row.visibility as Visibility,
    ownerId: row.ownerId,
  };
}

async function guard(
  db: Database,
  user: User,
  resourceType: ResourceType,
  row: { id: number; orgId: number; visibility: string; ownerId: number | null },
  mode: 'read' | 'write' | 'manage',
) {
  const grant = await permissionFor(db, user, resourceType, row.id);
  const resource = subject(row);
  const allowed = mode === 'read'
    ? canRead(user, resource, grant)
    : mode === 'write'
      ? canWrite(user, resource, grant)
      : canManage(user, resource, grant);
  if (!allowed) throw new ServiceError('Resource not found', 404);
}

export async function listSuites(db: Database, user: User) {
  return db.select().from(testSuites).where(readableWhere(
    testSuites.id, testSuites.orgId, testSuites.visibility, testSuites.createdBy, user, 'test_suite',
  )).orderBy(desc(testSuites.createdAt));
}

export async function getSuite(db: Database, user: User, id: number) {
  const [row] = await db.select().from(testSuites).where(and(eq(testSuites.id, id), eq(testSuites.orgId, user.orgId))).limit(1);
  if (!row) throw new ServiceError('Resource not found', 404);
  await guard(db, user, 'test_suite', { ...row, ownerId: row.createdBy }, 'read');
  const entries = await db.select().from(testRunEntries).where(and(eq(testRunEntries.testSuiteId, id), eq(testRunEntries.orgId, user.orgId)));
  return { ...row, entries };
}

export async function createSuite(db: Database, user: User, input: z.infer<typeof suiteInputSchema>) {
  if (user.role === 'viewer') throw new ServiceError('Viewers cannot modify resources', 403);
  await ensureCases(db, user.orgId, input.testCaseIds);
  const visibility = input.visibility ?? 'public';
  const [suite] = await db.insert(testSuites).values({
    orgId: user.orgId,
    title: input.title,
    description: input.description ?? null,
    status: input.status ?? 'In Progress',
    visibility,
    createdBy: user.id,
    updatedAt: new Date().toISOString(),
  }).returning();
  for (const testCaseId of input.testCaseIds) {
    const [entry] = await db.insert(testRunEntries).values({
      orgId: user.orgId,
      testSuiteId: suite.id,
      testCaseId,
      status: 'Not Run',
      assignedTo: user.id,
    }).returning();
    const steps = await db.select().from(testCaseSteps).where(eq(testCaseSteps.testCaseId, testCaseId)).orderBy(testCaseSteps.stepNumber);
    if (steps.length > 0) {
      await db.insert(testRunStepResults).values(steps.map((step) => ({
        testRunEntryId: entry.id,
        stepNumber: step.stepNumber,
        action: step.action,
        expectedResult: step.expectedResult,
        status: 'Not Run',
      })));
    }
  }
  await applyVisibility(db, user, 'test_suite', suite.id, visibility, input.memberAccess);
  return suite;
}

export async function updateSuite(db: Database, user: User, id: number, input: Partial<z.infer<typeof suiteInputSchema>>) {
  const current = await getSuite(db, user, id);
  await guard(db, user, 'test_suite', { ...current, ownerId: current.createdBy }, 'write');
  const visibility = input.visibility ?? current.visibility;
  const [updated] = await db.update(testSuites).set({
    title: input.title ?? current.title,
    description: input.description === undefined ? current.description : input.description,
    status: input.status ?? current.status,
    visibility,
    updatedAt: new Date().toISOString(),
  }).where(and(eq(testSuites.id, id), eq(testSuites.orgId, user.orgId))).returning();
  if (input.memberAccess || input.visibility) {
    await applyVisibility(db, user, 'test_suite', id, visibility as Visibility, input.memberAccess);
  }
  return updated;
}

export async function deleteSuite(db: Database, user: User, id: number) {
  const current = await getSuite(db, user, id);
  await guard(db, user, 'test_suite', { ...current, ownerId: current.createdBy }, 'manage');
  await db.delete(testSuites).where(and(eq(testSuites.id, id), eq(testSuites.orgId, user.orgId)));
  await db.delete(resourcePermissions).where(and(
    eq(resourcePermissions.orgId, user.orgId),
    eq(resourcePermissions.resourceType, 'test_suite'),
    eq(resourcePermissions.resourceId, id),
  ));
  return { success: true };
}

export async function listPlans(db: Database, user: User) {
  return db.select().from(testPlans).where(readableWhere(
    testPlans.id, testPlans.orgId, testPlans.visibility, testPlans.createdBy, user, 'test_plan',
  )).orderBy(desc(testPlans.createdAt));
}

export async function getPlan(db: Database, user: User, id: number) {
  const [row] = await db.select().from(testPlans).where(and(eq(testPlans.id, id), eq(testPlans.orgId, user.orgId))).limit(1);
  if (!row) throw new ServiceError('Resource not found', 404);
  await guard(db, user, 'test_plan', { ...row, ownerId: row.createdBy }, 'read');
  const links = await db.select().from(testPlanCases).where(eq(testPlanCases.planId, id));
  return { ...row, testCaseIds: links.map((link) => link.testCaseId) };
}

async function setPlanCases(db: Database, planId: number, ids: number[]) {
  await db.delete(testPlanCases).where(eq(testPlanCases.planId, planId));
  if (ids.length === 0) return;
  await db.insert(testPlanCases).values([...new Set(ids)].map((testCaseId) => ({ planId, testCaseId })));
}

export async function createPlan(db: Database, user: User, input: z.infer<typeof planInputSchema>) {
  if (user.role === 'viewer') throw new ServiceError('Viewers cannot modify resources', 403);
  const ids = input.testCaseIds ?? [];
  await ensureCases(db, user.orgId, ids);
  const visibility = input.visibility ?? 'public';
  const [plan] = await db.insert(testPlans).values({
    orgId: user.orgId,
    title: input.title,
    description: input.description ?? null,
    visibility,
    createdBy: user.id,
    updatedAt: new Date().toISOString(),
  }).returning();
  await setPlanCases(db, plan.id, ids);
  await applyVisibility(db, user, 'test_plan', plan.id, visibility, input.memberAccess);
  return plan;
}

export async function updatePlan(db: Database, user: User, id: number, input: Partial<z.infer<typeof planInputSchema>>) {
  const current = await getPlan(db, user, id);
  await guard(db, user, 'test_plan', { ...current, ownerId: current.createdBy }, 'write');
  if (input.testCaseIds) await ensureCases(db, user.orgId, input.testCaseIds);
  const visibility = input.visibility ?? current.visibility;
  const [updated] = await db.update(testPlans).set({
    title: input.title ?? current.title,
    description: input.description === undefined ? current.description : input.description,
    visibility,
    updatedAt: new Date().toISOString(),
  }).where(and(eq(testPlans.id, id), eq(testPlans.orgId, user.orgId))).returning();
  if (input.testCaseIds) await setPlanCases(db, id, input.testCaseIds);
  if (input.memberAccess || input.visibility) {
    await applyVisibility(db, user, 'test_plan', id, visibility as Visibility, input.memberAccess);
  }
  return updated;
}

export async function deletePlan(db: Database, user: User, id: number) {
  const current = await getPlan(db, user, id);
  await guard(db, user, 'test_plan', { ...current, ownerId: current.createdBy }, 'manage');
  await db.delete(testPlans).where(and(eq(testPlans.id, id), eq(testPlans.orgId, user.orgId)));
  return { success: true };
}

async function loadCase(db: Database, user: User, id: number) {
  const [row] = await db.select().from(testCases).where(and(eq(testCases.id, id), eq(testCases.orgId, user.orgId))).limit(1);
  if (!row) throw new ServiceError('Resource not found', 404);
  await guard(db, user, 'test_case', { ...row, ownerId: row.authorId }, 'read');
  const steps = await db.select().from(testCaseSteps).where(eq(testCaseSteps.testCaseId, id)).orderBy(testCaseSteps.stepNumber);
  const caseTags = await db.select({ tag: tags }).from(testCaseTags).leftJoin(tags, eq(testCaseTags.tagId, tags.id)).where(eq(testCaseTags.testCaseId, id));
  const reqs = await db.select().from(testCaseRequirements).where(eq(testCaseRequirements.testCaseId, id));
  return {
    ...row,
    steps,
    tags: caseTags.map((item) => item.tag?.name).filter((name): name is string => !!name),
    requirementIds: reqs.map((item) => item.requirementId),
  };
}

export async function listCases(db: Database, user: User) {
  return db.select().from(testCases).where(readableWhere(
    testCases.id, testCases.orgId, testCases.visibility, testCases.authorId, user, 'test_case',
  )).orderBy(desc(testCases.createdAt));
}

export async function getCase(db: Database, user: User, id: number) {
  return loadCase(db, user, id);
}

async function syncTags(db: Database, orgId: number, caseId: number, names: string[]) {
  await db.delete(testCaseTags).where(eq(testCaseTags.testCaseId, caseId));
  for (const raw of names) {
    const name = raw.trim();
    if (!name) continue;
    let [tag] = await db.select().from(tags).where(and(eq(tags.orgId, orgId), eq(tags.name, name))).limit(1);
    if (!tag) {
      [tag] = await db.insert(tags).values({ orgId, name }).returning();
    }
    await db.insert(testCaseTags).values({ testCaseId: caseId, tagId: tag.id });
  }
}

async function syncRequirements(db: Database, orgId: number, caseId: number, ids: number[]) {
  await db.delete(testCaseRequirements).where(eq(testCaseRequirements.testCaseId, caseId));
  if (ids.length === 0) return;
  const unique = [...new Set(ids)];
  const rows = await db.select({ id: requirements.id }).from(requirements).where(and(eq(requirements.orgId, orgId), inArray(requirements.id, unique)));
  if (rows.length !== unique.length) throw new ServiceError('One or more requirements are not in this organization', 400);
  await db.insert(testCaseRequirements).values(unique.map((requirementId) => ({ testCaseId: caseId, requirementId })));
}

export async function createCase(db: Database, user: User, input: z.infer<typeof caseInputSchema>) {
  if (user.role === 'viewer') throw new ServiceError('Viewers cannot modify resources', 403);
  const visibility = input.visibility ?? 'public';
  const [created] = await db.insert(testCases).values({
    orgId: user.orgId,
    title: input.title,
    description: input.description ?? null,
    preConditions: input.preConditions ?? null,
    priority: input.priority ?? 'Medium',
    status: input.status ?? 'Draft',
    isAutomated: input.isAutomated ?? false,
    visibility,
    folderId: input.folderId ?? null,
    authorId: user.id,
  }).returning();
  if (input.steps && input.steps.length > 0) {
    await db.insert(testCaseSteps).values(input.steps.map((step, index) => ({
      testCaseId: created.id,
      stepNumber: index + 1,
      action: step.action,
      expectedResult: step.expectedResult ?? null,
    })));
  }
  if (input.tags) await syncTags(db, user.orgId, created.id, input.tags);
  if (input.requirementIds) await syncRequirements(db, user.orgId, created.id, input.requirementIds);
  await applyVisibility(db, user, 'test_case', created.id, visibility, input.memberAccess);
  return loadCase(db, user, created.id);
}

export async function updateCase(db: Database, user: User, id: number, input: Partial<z.infer<typeof caseInputSchema>>) {
  const current = await loadCase(db, user, id);
  await guard(db, user, 'test_case', { ...current, ownerId: current.authorId }, 'write');
  const visibility = input.visibility ?? current.visibility;
  await db.update(testCases).set({
    title: input.title ?? current.title,
    description: input.description === undefined ? current.description : input.description,
    preConditions: input.preConditions === undefined ? current.preConditions : input.preConditions,
    priority: input.priority ?? current.priority,
    status: input.status ?? current.status,
    isAutomated: input.isAutomated ?? current.isAutomated,
    visibility,
    folderId: input.folderId === undefined ? current.folderId : input.folderId,
  }).where(and(eq(testCases.id, id), eq(testCases.orgId, user.orgId)));
  if (input.steps) {
    await db.delete(testCaseSteps).where(eq(testCaseSteps.testCaseId, id));
    if (input.steps.length > 0) {
      await db.insert(testCaseSteps).values(input.steps.map((step, index) => ({
        testCaseId: id,
        stepNumber: index + 1,
        action: step.action,
        expectedResult: step.expectedResult ?? null,
      })));
    }
  }
  if (input.tags) await syncTags(db, user.orgId, id, input.tags);
  if (input.requirementIds) await syncRequirements(db, user.orgId, id, input.requirementIds);
  if (input.memberAccess || input.visibility) {
    await applyVisibility(db, user, 'test_case', id, visibility as Visibility, input.memberAccess);
  }
  return loadCase(db, user, id);
}

export async function deleteCase(db: Database, user: User, id: number) {
  const current = await loadCase(db, user, id);
  await guard(db, user, 'test_case', { ...current, ownerId: current.authorId }, 'manage');
  await db.delete(testCases).where(and(eq(testCases.id, id), eq(testCases.orgId, user.orgId)));
  return { success: true };
}

export async function listRuns(db: Database, user: User) {
  return db.select().from(testRuns).where(readableWhere(
    testRuns.id, testRuns.orgId, testRuns.visibility, testRuns.createdBy, user, 'test_run',
  )).orderBy(desc(testRuns.createdAt));
}

export async function getRun(db: Database, user: User, id: number) {
  const [row] = await db.select().from(testRuns).where(and(eq(testRuns.id, id), eq(testRuns.orgId, user.orgId))).limit(1);
  if (!row) throw new ServiceError('Resource not found', 404);
  await guard(db, user, 'test_run', { ...row, ownerId: row.createdBy }, 'read');
  const results = await db.select().from(testResults).where(and(eq(testResults.testRunId, id), eq(testResults.orgId, user.orgId)));
  return { ...row, results };
}

export async function runSummary(db: Database, user: User, id: number) {
  const run = await getRun(db, user, id);
  const counts = { passed: 0, failed: 0, blocked: 0, skipped: 0, untested: 0 };
  for (const result of run.results) {
    const status = result.status as ResultStatus;
    if (status in counts) counts[status] += 1;
  }
  return {
    id: run.id,
    title: run.title,
    status: run.status,
    visibility: run.visibility,
    total: run.results.length,
    counts,
  };
}

export async function createRun(db: Database, user: User, input: z.infer<typeof runInputSchema>) {
  if (user.role === 'viewer') throw new ServiceError('Viewers cannot modify resources', 403);
  const ids = input.testCaseIds ?? [];
  await ensureCases(db, user.orgId, ids);
  if (input.suiteId) {
    const [suite] = await db.select({ id: testSuites.id }).from(testSuites).where(and(eq(testSuites.id, input.suiteId), eq(testSuites.orgId, user.orgId))).limit(1);
    if (!suite) throw new ServiceError('Suite not found in this organization', 400);
  }
  if (input.planId) {
    const [plan] = await db.select({ id: testPlans.id }).from(testPlans).where(and(eq(testPlans.id, input.planId), eq(testPlans.orgId, user.orgId))).limit(1);
    if (!plan) throw new ServiceError('Plan not found in this organization', 400);
  }
  const visibility = input.visibility ?? 'public';
  const [run] = await db.insert(testRuns).values({
    orgId: user.orgId,
    title: input.title,
    description: input.description ?? null,
    suiteId: input.suiteId ?? null,
    planId: input.planId ?? null,
    status: input.status ?? 'In Progress',
    visibility,
    createdBy: user.id,
    updatedAt: new Date().toISOString(),
  }).returning();
  if (ids.length > 0) {
    await db.insert(testResults).values(ids.map((testCaseId) => ({
      orgId: user.orgId,
      testRunId: run.id,
      testCaseId,
      status: 'untested' as const,
      visibility,
      executedBy: user.id,
      updatedAt: new Date().toISOString(),
    })));
  }
  await applyVisibility(db, user, 'test_run', run.id, visibility, input.memberAccess);
  return getRun(db, user, run.id);
}

export async function updateRun(db: Database, user: User, id: number, input: Partial<z.infer<typeof runInputSchema>>) {
  const current = await getRun(db, user, id);
  await guard(db, user, 'test_run', { ...current, ownerId: current.createdBy }, 'write');
  const visibility = input.visibility ?? current.visibility;
  const [updated] = await db.update(testRuns).set({
    title: input.title ?? current.title,
    description: input.description === undefined ? current.description : input.description,
    status: input.status ?? current.status,
    visibility,
    suiteId: input.suiteId === undefined ? current.suiteId : input.suiteId,
    planId: input.planId === undefined ? current.planId : input.planId,
    updatedAt: new Date().toISOString(),
  }).where(and(eq(testRuns.id, id), eq(testRuns.orgId, user.orgId))).returning();
  if (input.memberAccess || input.visibility) {
    await applyVisibility(db, user, 'test_run', id, visibility as Visibility, input.memberAccess);
  }
  return updated;
}

export async function deleteRun(db: Database, user: User, id: number) {
  const current = await getRun(db, user, id);
  await guard(db, user, 'test_run', { ...current, ownerId: current.createdBy }, 'manage');
  await db.delete(testRuns).where(and(eq(testRuns.id, id), eq(testRuns.orgId, user.orgId)));
  return { success: true };
}

export async function recordResult(db: Database, user: User, input: z.infer<typeof resultInputSchema>) {
  const run = await getRun(db, user, input.runId);
  await guard(db, user, 'test_run', { ...run, ownerId: run.createdBy }, 'write');
  await ensureCases(db, user.orgId, [input.testCaseId]);
  const now = new Date().toISOString();
  const [existing] = await db.select().from(testResults).where(and(
    eq(testResults.testRunId, input.runId),
    eq(testResults.testCaseId, input.testCaseId),
    eq(testResults.orgId, user.orgId),
  )).limit(1);
  if (existing) {
    const [updated] = await db.update(testResults).set({
      status: input.status,
      actualResult: input.actualResult === undefined ? existing.actualResult : input.actualResult,
      durationMs: input.durationMs === undefined ? existing.durationMs : input.durationMs,
      defects: input.defects === undefined ? existing.defects : input.defects,
      executedBy: user.id,
      executedAt: now,
      updatedAt: now,
    }).where(eq(testResults.id, existing.id)).returning();
    return updated;
  }
  const [created] = await db.insert(testResults).values({
    orgId: user.orgId,
    testRunId: input.runId,
    testCaseId: input.testCaseId,
    status: input.status,
    actualResult: input.actualResult ?? null,
    durationMs: input.durationMs ?? null,
    defects: input.defects ?? null,
    visibility: run.visibility,
    executedBy: user.id,
    executedAt: now,
    updatedAt: now,
  }).returning();
  return created;
}

export function safeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() || 'file';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '').slice(0, 120);
  return cleaned || 'file';
}

export function decodeBase64(payload: string): Uint8Array {
  const data = payload.includes(',') ? payload.slice(payload.indexOf(',') + 1) : payload;
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function mimeMatches(bytes: Uint8Array, contentType: string): boolean {
  if (!ALLOWED_MIME.has(contentType)) return false;
  const starts = (...sig: number[]) => sig.every((value, index) => bytes[index] === value);
  if (contentType === 'image/png') return starts(0x89, 0x50, 0x4e, 0x47);
  if (contentType === 'image/jpeg') return starts(0xff, 0xd8, 0xff);
  if (contentType === 'image/gif') return starts(0x47, 0x49, 0x46);
  if (contentType === 'application/pdf') return starts(0x25, 0x50, 0x44, 0x46);
  if (contentType === 'application/zip') return starts(0x50, 0x4b);
  if (contentType === 'image/webp') {
    return starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  }
  const sample = bytes.subarray(0, Math.min(bytes.length, 512));
  return !sample.includes(0);
}

async function parentWritable(db: Database, user: User, resourceType: z.infer<typeof attachmentInputSchema>['resourceType'], resourceId: number) {
  if (resourceType === 'test_case') {
    const row = await loadCase(db, user, resourceId);
    await guard(db, user, 'test_case', { ...row, ownerId: row.authorId }, 'write');
    return row.visibility as Visibility;
  }
  if (resourceType === 'test_suite') {
    const row = await getSuite(db, user, resourceId);
    await guard(db, user, 'test_suite', { ...row, ownerId: row.createdBy }, 'write');
    return row.visibility as Visibility;
  }
  if (resourceType === 'test_plan') {
    const row = await getPlan(db, user, resourceId);
    await guard(db, user, 'test_plan', { ...row, ownerId: row.createdBy }, 'write');
    return row.visibility as Visibility;
  }
  if (resourceType === 'test_run') {
    const row = await getRun(db, user, resourceId);
    await guard(db, user, 'test_run', { ...row, ownerId: row.createdBy }, 'write');
    return row.visibility as Visibility;
  }
  const [row] = await db.select().from(testResults).where(and(eq(testResults.id, resourceId), eq(testResults.orgId, user.orgId))).limit(1);
  if (!row) throw new ServiceError('Resource not found', 404);
  await guard(db, user, 'test_result', { id: row.id, orgId: row.orgId, visibility: row.visibility, ownerId: row.executedBy }, 'write');
  return row.visibility as Visibility;
}

export async function storeAttachment(
  db: Database,
  env: Bindings,
  user: User,
  input: { resourceType: z.infer<typeof attachmentInputSchema>['resourceType']; resourceId: number; filename: string; contentType: string },
  bytes: Uint8Array,
) {
  if (!env.ATTACHMENTS) throw new ServiceError('Attachment storage is not configured', 500);
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_ATTACHMENT_BYTES) {
    throw new ServiceError('Attachment must be between 1 byte and 10 MB', 400);
  }
  if (!mimeMatches(bytes, input.contentType)) {
    throw new ServiceError('File type is not allowed or does not match its contents', 400);
  }
  const visibility = await parentWritable(db, user, input.resourceType, input.resourceId);
  const filename = safeFilename(input.filename);
  const storageKey = `${user.orgId}/${input.resourceType}/${input.resourceId}/${crypto.randomUUID()}-${filename}`;
  await env.ATTACHMENTS.put(storageKey, bytes, {
    httpMetadata: { contentType: input.contentType },
    customMetadata: { orgId: String(user.orgId), uploadedBy: String(user.id) },
  });
  const [row] = await db.insert(attachments).values({
    orgId: user.orgId,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    filename,
    contentType: input.contentType,
    sizeBytes: bytes.byteLength,
    storageKey,
    visibility,
    uploadedBy: user.id,
  }).returning();
  return {
    id: row.id,
    filename: row.filename,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    createdAt: row.createdAt,
  };
}
