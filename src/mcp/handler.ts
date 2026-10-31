import { z } from 'zod';
import type { Context } from 'hono';
import type { Bindings, User } from '../types';
import { createDb } from '../db';
import { ServiceError } from '../services/catalog';
import * as catalog from '../services/catalog';

type RpcId = string | number | null;

interface RpcRequest {
  jsonrpc?: string;
  id?: RpcId;
  method?: string;
  params?: unknown;
}

const visibility = { type: 'string', enum: ['public', 'private'] };
const grants = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      userId: { type: 'integer' },
      permissionLevel: { type: 'string', enum: ['read', 'write', 'manage'] },
    },
    required: ['userId', 'permissionLevel'],
  },
};
function tool(name: string, description: string, properties: Record<string, unknown>, required: string[] = []) {
  return {
    name,
    description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
  };
}

const TOOLS = [
  tool('suites_list', 'List test suites visible in the caller organization.', {}),
  tool('suites_get', 'Get one test suite and its execution entries.', { id: { type: 'integer' } }, ['id']),
  tool('suites_create', 'Create a test suite and snapshot the selected cases.', {
    title: { type: 'string' },
    description: { type: 'string' },
    visibility,
    testCaseIds: { type: 'array', items: { type: 'integer' } },
    memberAccess: grants,
  }, ['title', 'testCaseIds']),
  tool('suites_update', 'Update a test suite title, status, or visibility.', {
    id: { type: 'integer' }, title: { type: 'string' }, description: { type: 'string' }, status: { type: 'string' }, visibility, memberAccess: grants,
  }, ['id']),
  tool('suites_delete', 'Delete a test suite.', { id: { type: 'integer' } }, ['id']),
  tool('plans_list', 'List test plans visible in the caller organization.', {}),
  tool('plans_get', 'Get one test plan and its linked case ids.', { id: { type: 'integer' } }, ['id']),
  tool('plans_create', 'Create a test plan.', {
    title: { type: 'string' }, description: { type: 'string' }, visibility,
    testCaseIds: { type: 'array', items: { type: 'integer' } }, memberAccess: grants,
  }, ['title']),
  tool('plans_update', 'Update a test plan.', {
    id: { type: 'integer' }, title: { type: 'string' }, description: { type: 'string' }, visibility,
    testCaseIds: { type: 'array', items: { type: 'integer' } }, memberAccess: grants,
  }, ['id']),
  tool('plans_delete', 'Delete a test plan.', { id: { type: 'integer' } }, ['id']),
  tool('cases_list', 'List test cases visible in the caller organization.', {}),
  tool('cases_get', 'Get a test case with steps, tags, and linked requirements.', { id: { type: 'integer' } }, ['id']),
  tool('cases_create', 'Create a test case with steps, priority, and user-story links.', {
    title: { type: 'string' },
    description: { type: 'string' },
    preConditions: { type: 'string' },
    priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
    status: { type: 'string' },
    isAutomated: { type: 'boolean' },
    folderId: { type: 'integer' },
    visibility,
    steps: { type: 'array', items: { type: 'object', properties: { action: { type: 'string' }, expectedResult: { type: 'string' } }, required: ['action'] } },
    tags: { type: 'array', items: { type: 'string' } },
    requirementIds: { type: 'array', items: { type: 'integer' } },
    memberAccess: grants,
  }, ['title']),
  tool('cases_update', 'Update a test case.', {
    id: { type: 'integer' }, title: { type: 'string' }, description: { type: 'string' }, preConditions: { type: 'string' },
    priority: { type: 'string', enum: ['High', 'Medium', 'Low'] }, visibility, steps: { type: 'array' }, tags: { type: 'array', items: { type: 'string' } },
    requirementIds: { type: 'array', items: { type: 'integer' } }, memberAccess: grants,
  }, ['id']),
  tool('cases_delete', 'Delete a test case.', { id: { type: 'integer' } }, ['id']),
  tool('runs_list', 'List formal test runs.', {}),
  tool('runs_get', 'Get a test run and recorded results.', { id: { type: 'integer' } }, ['id']),
  tool('runs_create', 'Create a test run, optionally seeded with cases.', {
    title: { type: 'string' }, description: { type: 'string' }, visibility,
    suiteId: { type: 'integer' }, planId: { type: 'integer' },
    testCaseIds: { type: 'array', items: { type: 'integer' } }, memberAccess: grants,
  }, ['title']),
  tool('runs_update', 'Update a test run.', {
    id: { type: 'integer' }, title: { type: 'string' }, description: { type: 'string' }, status: { type: 'string' }, visibility, memberAccess: grants,
  }, ['id']),
  tool('runs_delete', 'Delete a test run.', { id: { type: 'integer' } }, ['id']),
  tool('results_record', 'Record execution status, notes, duration, and defects for a case inside a run.', {
    runId: { type: 'integer' },
    testCaseId: { type: 'integer' },
    status: { type: 'string', enum: ['passed', 'failed', 'blocked', 'skipped', 'untested'] },
    actualResult: { type: 'string' },
    durationMs: { type: 'integer' },
    defects: { type: 'string' },
  }, ['runId', 'testCaseId', 'status']),
  tool('attachments_upload', 'Store a base64 file on the organization attachment bucket, or request a signed upload when dataBase64 is omitted.', {
    resourceType: { type: 'string', enum: ['test_case', 'test_suite', 'test_plan', 'test_run', 'test_result'] },
    resourceId: { type: 'integer' },
    filename: { type: 'string' },
    contentType: { type: 'string' },
    dataBase64: { type: 'string' },
  }, ['resourceType', 'resourceId', 'filename', 'contentType']),
];

const READ_TOOLS = new Set(['suites_list', 'suites_get', 'plans_list', 'plans_get', 'cases_list', 'cases_get', 'runs_list', 'runs_get']);

function allows(user: User, toolName: string): boolean {
  const needed = READ_TOOLS.has(toolName) ? 'read' : 'write';
  if (user.scopes.includes('*') || user.scopes.includes(needed)) return true;
  if (needed === 'read' && (user.scopes.includes('write') || user.scopes.includes('admin'))) return true;
  if (needed === 'write' && user.scopes.includes('admin')) return true;
  return false;
}

function rpcError(id: RpcId, code: number, message: string) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

function rpcResult(id: RpcId, result: unknown) {
  return { jsonrpc: '2.0', id, result };
}

async function callTool(c: Context<{ Bindings: Bindings }>, user: User, name: string, args: unknown) {
  if (!allows(user, name)) throw new ServiceError('API key scope does not allow this tool', 403);
  if (user.role === 'viewer' && !READ_TOOLS.has(name)) throw new ServiceError('Viewers cannot modify resources', 403);
  const db = createDb(c.env.DB);
  const data = (args && typeof args === 'object') ? args as Record<string, unknown> : {};
  const readId = () => z.number().int().positive().parse(data.id);

  switch (name) {
    case 'suites_list': return catalog.listSuites(db, user);
    case 'suites_get': return catalog.getSuite(db, user, readId());
    case 'suites_create': return catalog.createSuite(db, user, catalog.suiteInputSchema.parse(data));
    case 'suites_update': {
      const { id: suiteId, ...rest } = catalog.suiteInputSchema.partial().extend({ id: z.number().int().positive() }).parse(data);
      return catalog.updateSuite(db, user, suiteId, rest);
    }
    case 'suites_delete': return catalog.deleteSuite(db, user, readId());
    case 'plans_list': return catalog.listPlans(db, user);
    case 'plans_get': return catalog.getPlan(db, user, readId());
    case 'plans_create': return catalog.createPlan(db, user, catalog.planInputSchema.parse(data));
    case 'plans_update': {
      const { id: planId, ...rest } = catalog.planInputSchema.partial().extend({ id: z.number().int().positive() }).parse(data);
      return catalog.updatePlan(db, user, planId, rest);
    }
    case 'plans_delete': return catalog.deletePlan(db, user, readId());
    case 'cases_list': return catalog.listCases(db, user);
    case 'cases_get': return catalog.getCase(db, user, readId());
    case 'cases_create': return catalog.createCase(db, user, catalog.caseInputSchema.parse(data));
    case 'cases_update': {
      const { id: caseId, ...rest } = catalog.caseInputSchema.partial().extend({ id: z.number().int().positive() }).parse(data);
      return catalog.updateCase(db, user, caseId, rest);
    }
    case 'cases_delete': return catalog.deleteCase(db, user, readId());
    case 'runs_list': return catalog.listRuns(db, user);
    case 'runs_get': return catalog.getRun(db, user, readId());
    case 'runs_create': return catalog.createRun(db, user, catalog.runInputSchema.parse(data));
    case 'runs_update': {
      const { id: runId, ...rest } = catalog.runInputSchema.partial().extend({ id: z.number().int().positive() }).parse(data);
      return catalog.updateRun(db, user, runId, rest);
    }
    case 'runs_delete': return catalog.deleteRun(db, user, readId());
    case 'results_record': return catalog.recordResult(db, user, catalog.resultInputSchema.parse(data));
    case 'attachments_upload': {
      const parsed = catalog.attachmentInputSchema.parse(data);
      if (!parsed.dataBase64) {
        const tokenBytes = new Uint8Array(24);
        crypto.getRandomValues(tokenBytes);
        const token = Array.from(tokenBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
        const origin = new URL(c.req.url).origin;
        await c.env.SESSIONS.put(`upload:${token}`, JSON.stringify({
          orgId: user.orgId,
          userId: user.id,
          resourceType: parsed.resourceType,
          resourceId: parsed.resourceId,
          filename: parsed.filename,
          contentType: parsed.contentType,
        }), { expirationTtl: 600 });
        return {
          uploadUrl: `${origin}/api/attachments/upload/${token}`,
          method: 'PUT',
          expiresInSeconds: 600,
          headers: { 'Content-Type': parsed.contentType },
        };
      }
      return catalog.storeAttachment(db, c.env, user, parsed, catalog.decodeBase64(parsed.dataBase64));
    }
    default:
      throw new ServiceError(`Unknown tool: ${name}`, 404);
  }
}

async function handleMethod(c: Context<{ Bindings: Bindings }>, user: User | null, request: RpcRequest) {
  const id = request.id ?? null;
  if (request.jsonrpc !== '2.0' || !request.method) return rpcError(id, -32600, 'Invalid Request');
  if (!user && request.method !== 'ping') return rpcError(id, -32001, 'Authentication required');

  try {
    switch (request.method) {
      case 'ping':
        return rpcResult(id, {});
      case 'initialize':
        return rpcResult(id, {
          protocolVersion: '2025-03-26',
          capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
          serverInfo: { name: 'testcase-pro', version: '1.0.0' },
        });
      case 'notifications/initialized':
        return null;
      case 'tools/list':
        return rpcResult(id, { tools: TOOLS });
      case 'tools/call': {
        const params = z.object({ name: z.string(), arguments: z.unknown().optional() }).parse(request.params ?? {});
        const result = await callTool(c, user as User, params.name, params.arguments ?? {});
        return rpcResult(id, { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result, isError: false });
      }
      case 'resources/list': {
        const db = createDb(c.env.DB);
        const actor = user as User;
        const [suites, plans, runs] = await Promise.all([
          catalog.listSuites(db, actor),
          catalog.listPlans(db, actor),
          catalog.listRuns(db, actor),
        ]);
        return rpcResult(id, {
          resources: [
            ...suites.slice(0, 50).map((suite) => ({ uri: `tcm://suites/${suite.id}`, name: suite.title, mimeType: 'application/json' })),
            ...plans.slice(0, 50).map((plan) => ({ uri: `tcm://plans/${plan.id}`, name: plan.title, mimeType: 'application/json' })),
            ...runs.slice(0, 50).map((run) => ({ uri: `tcm://runs/${run.id}/summary`, name: `${run.title} summary`, mimeType: 'application/json' })),
          ],
        });
      }
      case 'resources/read': {
        const params = z.object({ uri: z.string() }).parse(request.params ?? {});
        const db = createDb(c.env.DB);
        const actor = user as User;
        const suiteMatch = params.uri.match(/^tcm:\/\/suites\/(\d+)$/);
        const planMatch = params.uri.match(/^tcm:\/\/plans\/(\d+)$/);
        const runMatch = params.uri.match(/^tcm:\/\/runs\/(\d+)\/summary$/);
        let payload: unknown;
        if (suiteMatch) payload = await catalog.getSuite(db, actor, parseInt(suiteMatch[1], 10));
        else if (planMatch) payload = await catalog.getPlan(db, actor, parseInt(planMatch[1], 10));
        else if (runMatch) payload = await catalog.runSummary(db, actor, parseInt(runMatch[1], 10));
        else return rpcError(id, -32602, 'Unknown resource URI');
        return rpcResult(id, { contents: [{ uri: params.uri, mimeType: 'application/json', text: JSON.stringify(payload) }] });
      }
      default:
        return rpcError(id, -32601, 'Method not found');
    }
  } catch (error) {
    if (error instanceof z.ZodError) return rpcError(id, -32602, error.issues.map((issue) => issue.message).join('; '));
    if (error instanceof ServiceError) {
      const code = error.status === 403 ? -32002 : error.status === 404 ? -32004 : -32602;
      return rpcError(id, code, error.message);
    }
    console.error('MCP error:', error);
    return rpcError(id, -32603, 'Internal error');
  }
}

function wantsSse(c: Context) {
  return (c.req.header('Accept') || '').includes('text/event-stream');
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function sseResponse(body: unknown, status = 200) {
  const payload = `event: message\ndata: ${JSON.stringify(body)}\n\n`;
  return new Response(payload, {
    status,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}

export async function mcpPost(c: Context<{ Bindings: Bindings }>) {
  const user = c.get('user');
  let payload: unknown;
  try {
    payload = await c.req.json();
  } catch {
    const body = rpcError(null, -32700, 'Parse error');
    return wantsSse(c) ? sseResponse(body, 400) : jsonResponse(body, 400);
  }
  if (Array.isArray(payload)) {
    const responses = [];
    for (const item of payload) {
      const response = await handleMethod(c, user, item as RpcRequest);
      if (response) responses.push(response);
    }
    if (responses.length === 0) return new Response(null, { status: 202 });
    return wantsSse(c) ? sseResponse(responses) : jsonResponse(responses);
  }
  const response = await handleMethod(c, user, payload as RpcRequest);
  if (!response) return new Response(null, { status: 202 });
  return wantsSse(c) ? sseResponse(response) : jsonResponse(response);
}

export function mcpSse(c: Context<{ Bindings: Bindings }>) {
  const user = c.get('user');
  if (!user) return jsonResponse(rpcError(null, -32001, 'Authentication required'), 401);
  const origin = new URL(c.req.url).origin;
  let timer: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (chunk: string) => controller.enqueue(encoder.encode(chunk));
      send(`event: endpoint\ndata: ${JSON.stringify({ url: `${origin}/mcp` })}\n\n`);
      timer = setInterval(() => {
        try { send(`: keepalive\n\n`); } catch { if (timer) clearInterval(timer); }
      }, 15000);
    },
    cancel() {
      if (timer) clearInterval(timer);
    },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
