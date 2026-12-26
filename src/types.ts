import type { D1Database, KVNamespace, R2Bucket } from '@cloudflare/workers-types';

export type Role = 'admin' | 'manager' | 'tester' | 'viewer';
export type UserStatus = 'active' | 'invited' | 'disabled';
export type Visibility = 'public' | 'private';
export type PermissionLevel = 'read' | 'write' | 'manage';
export type ResourceType = 'test_suite' | 'test_plan' | 'test_case' | 'test_run' | 'test_result' | 'attachment';
export type ResultStatus = 'passed' | 'failed' | 'blocked' | 'skipped' | 'untested';

export type Bindings = {
  DB: D1Database;
  SESSIONS: KVNamespace;
  JWT_SECRET: string;
  ATTACHMENTS: R2Bucket;
  AI?: any;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
};

export interface User {
  id: number;
  email: string;
  fullName: string | null;
  orgId: number;
  orgName: string;
  role: Role;
  status: UserStatus;
  authMethod: 'session' | 'api_key';
  scopes: string[];
}

export interface JWTPayload {
  sub: string;
  email: string;
  name: string | null;
  orgId?: number;
  role?: Role;
  exp: number;
  iat: number;
}

export interface Folder {
  id: number;
  name: string;
  parentId: number | null;
  projectName: string | null;
}

export interface TestCase {
  id: number;
  title: string;
  description: string | null;
  preConditions: string | null;
  priority: string | null;
  status: string | null;
  isAutomated: boolean;
  folderId: number | null;
  authorId: number | null;
  createdAt: string | null;
}

export interface TestCaseStep {
  id: number;
  testCaseId: number;
  stepNumber: number;
  action: string;
  expectedResult: string | null;
}

export interface Tag {
  id: number;
  name: string;
}

export interface TestSuite {
  id: number;
  title: string;
  description: string | null;
  status: string | null;
  createdBy: number | null;
  createdAt: string | null;
}

export interface TestRunEntry {
  id: number;
  testSuiteId: number;
  testCaseId: number;
  status: string | null;
  actualResult: string | null;
  assignedTo: number | null;
  executedAt: string | null;
}

export interface TestRunStepResult {
  id: number;
  testRunEntryId: number;
  stepNumber: number;
  action: string | null;
  expectedResult: string | null;
  actualResult: string | null;
  status: string | null;
}

export interface DashboardStats {
  statusDistribution: Array<{ status: string; count: number }>;
  executionTrend: Array<{ date: string; count: number }>;
  summary: {
    totalTestCases: number;
    totalTestSuites: number;
    totalTestRuns: number;
    totalRequirements?: number;
  };
}

export interface Requirement {
  id: number;
  reqId: string;
  title: string;
  description: string | null;
  status: string | null;
  createdAt: string | null;
  testCaseCount?: number;
}

export interface TestCaseRequirement {
  testCaseId: number;
  requirementId: number;
}

