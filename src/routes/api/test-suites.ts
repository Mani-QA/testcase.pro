import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import type { Bindings } from '../../types';
import { createDb } from '../../db';
import { testSuites, testRunEntries, testCases, testCaseSteps, testRunStepResults, users } from '../../db/schema';
import { and, eq, sql } from 'drizzle-orm';
import { authMiddleware, requireAuth } from '../../middleware/auth';
import { setCacheHeaders, CacheTTL } from '../../middleware/cache';
import { readableWhere } from '../../lib/access';
import { ServiceError, suiteInputSchema, createSuite, deleteSuite, updateSuite } from '../../services/catalog';
import { getDemoSuitesWithStats } from '../../lib/guest-demo';

const testSuitesRoutes = new Hono<{ Bindings: Bindings }>();

// Apply middleware
testSuitesRoutes.use('*', authMiddleware);

// Create test suite schema
const createTestSuiteSchema = suiteInputSchema;

// GET /api/test-suites - Get all test suites
testSuitesRoutes.get('/', async (c) => {
  const db = createDb(c.env.DB);
  const user = c.get('user');
  if (!user) return c.json(getDemoSuitesWithStats());
  
  try {
    const suites = await db
      .select({
        suite: testSuites,
        creator: users,
      })
      .from(testSuites)
      .leftJoin(users, eq(testSuites.createdBy, users.id))
      .where(readableWhere(testSuites.id, testSuites.orgId, testSuites.visibility, testSuites.createdBy, user, 'test_suite'))
      .orderBy(sql`${testSuites.createdAt} DESC`);
    
    // Get stats for each suite
    const suitesWithStats = await Promise.all(
      suites.map(async ({ suite, creator }) => {
        const stats = await db
          .select({
            status: testRunEntries.status,
            count: sql<number>`count(*)`,
          })
          .from(testRunEntries)
          .where(eq(testRunEntries.testSuiteId, suite.id))
          .groupBy(testRunEntries.status);
        
        const total = stats.reduce((sum, s) => sum + Number(s.count), 0);
        const passed = stats.find(s => s.status === 'Passed')?.count || 0;
        const failed = stats.find(s => s.status === 'Failed')?.count || 0;
        const blocked = stats.find(s => s.status === 'Blocked')?.count || 0;
        const notRun = stats.find(s => s.status === 'Not Run')?.count || 0;
        
        return {
          ...suite,
          creator: creator ? { id: creator.id, fullName: creator.fullName, email: creator.email } : null,
          stats: {
            total,
            passed: Number(passed),
            failed: Number(failed),
            blocked: Number(blocked),
            notRun: Number(notRun),
          },
        };
      })
    );
    
    // Set cache headers for edge caching (2 min cache)
    setCacheHeaders(c, CacheTTL.LIST_API, { 
      staleWhileRevalidate: CacheTTL.LIST_API 
    });
    
    return c.json(suitesWithStats);
  } catch (error) {
    console.error('Get test suites error:', error);
    return c.json({ error: 'Failed to fetch test suites' }, 500);
  }
});

// GET /api/test-suites/:id - Get test suite by ID with entries
testSuitesRoutes.get('/:id', async (c) => {
  const id = parseInt(c.req.param('id'));
  const db = createDb(c.env.DB);
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required' }, 401);
  
  try {
    const [suite] = await db
      .select({
        suite: testSuites,
        creator: users,
      })
      .from(testSuites)
      .leftJoin(users, eq(testSuites.createdBy, users.id))
      .where(and(
        eq(testSuites.id, id),
        readableWhere(testSuites.id, testSuites.orgId, testSuites.visibility, testSuites.createdBy, user, 'test_suite'),
      ))
      .limit(1);
    
    if (!suite) {
      return c.json({ error: 'Test suite not found' }, 404);
    }
    
    // Get entries with test case details
    const entries = await db
      .select({
        entry: testRunEntries,
        testCase: testCases,
        assignee: users,
      })
      .from(testRunEntries)
      .leftJoin(testCases, eq(testRunEntries.testCaseId, testCases.id))
      .leftJoin(users, eq(testRunEntries.assignedTo, users.id))
      .where(and(eq(testRunEntries.testSuiteId, id), eq(testRunEntries.orgId, user.orgId)));
    
    // Get stats
    const stats = await db
      .select({
        status: testRunEntries.status,
        count: sql<number>`count(*)`,
      })
      .from(testRunEntries)
      .where(and(eq(testRunEntries.testSuiteId, id), eq(testRunEntries.orgId, user.orgId)))
      .groupBy(testRunEntries.status);
    
    const total = stats.reduce((sum, s) => sum + Number(s.count), 0);
    const passed = stats.find(s => s.status === 'Passed')?.count || 0;
    const failed = stats.find(s => s.status === 'Failed')?.count || 0;
    const blocked = stats.find(s => s.status === 'Blocked')?.count || 0;
    const notRun = stats.find(s => s.status === 'Not Run')?.count || 0;
    
    return c.json({
      ...suite.suite,
      creator: suite.creator ? { 
        id: suite.creator.id, 
        fullName: suite.creator.fullName, 
        email: suite.creator.email 
      } : null,
      entries: entries.map(({ entry, testCase, assignee }) => ({
        ...entry,
        testCase,
        assignee: assignee ? { 
          id: assignee.id, 
          fullName: assignee.fullName, 
          email: assignee.email 
        } : null,
      })),
      stats: {
        total,
        passed: Number(passed),
        failed: Number(failed),
        blocked: Number(blocked),
        notRun: Number(notRun),
      },
    });
  } catch (error) {
    console.error('Get test suite error:', error);
    return c.json({ error: 'Failed to fetch test suite' }, 500);
  }
});

// POST /api/test-suites - Create test suite
testSuitesRoutes.post('/', requireAuth, zValidator('json', createTestSuiteSchema), async (c) => {
  const input = c.req.valid('json');
  const user = c.get('user')!;
  const db = createDb(c.env.DB);
  
  try {
    const newSuite = await createSuite(db, user, input);
    return c.json(newSuite, 201);
  } catch (error) {
    if (error instanceof ServiceError) return c.json({ error: error.message }, error.status as 400);
    console.error('Create test suite error:', error);
    return c.json({ error: 'Failed to create test suite' }, 500);
  }
});

// PUT /api/test-suites/:id - Update test suite status
testSuitesRoutes.put('/:id', requireAuth, async (c) => {
  const id = parseInt(c.req.param('id'));
  const user = c.get('user')!;
  const db = createDb(c.env.DB);
  
  try {
    const body = await c.req.json();
    const parsed = suiteInputSchema.partial().safeParse(body);
    if (!parsed.success) return c.json({ error: 'Invalid test suite' }, 400);
    const updatedSuite = await updateSuite(db, user, id, parsed.data);
    return c.json(updatedSuite);
  } catch (error) {
    if (error instanceof ServiceError) return c.json({ error: error.message }, error.status as 400);
    console.error('Update test suite error:', error);
    return c.json({ error: 'Failed to update test suite' }, 500);
  }
});

// DELETE /api/test-suites/:id - Delete test suite
testSuitesRoutes.delete('/:id', requireAuth, async (c) => {
  const id = parseInt(c.req.param('id'));
  const user = c.get('user')!;
  const db = createDb(c.env.DB);
  
  try {
    return c.json(await deleteSuite(db, user, id));
  } catch (error) {
    if (error instanceof ServiceError) return c.json({ error: error.message }, error.status as 400);
    console.error('Delete test suite error:', error);
    return c.json({ error: 'Failed to delete test suite' }, 500);
  }
});

export { testSuitesRoutes };

