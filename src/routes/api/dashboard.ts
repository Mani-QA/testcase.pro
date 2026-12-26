import { Hono } from 'hono';
import type { Bindings } from '../../types';
import { createDb } from '../../db';
import { testCases, testSuites, testRunEntries } from '../../db/schema';
import { sql, gte, and } from 'drizzle-orm';
import { authMiddleware } from '../../middleware/auth';
import { format, subDays } from 'date-fns';
import { setCacheHeaders, CacheTTL } from '../../middleware/cache';
import { entryScope, readableWhere } from '../../lib/access';
import { getDemoDashboardData } from '../../lib/guest-demo';

const dashboardRoutes = new Hono<{ Bindings: Bindings }>();

// Apply middleware
dashboardRoutes.use('*', authMiddleware);

// GET /api/dashboard/stats - Get dashboard statistics
// Cache for 5 minutes - dashboard data doesn't need real-time updates
dashboardRoutes.get('/stats', async (c) => {
  const db = createDb(c.env.DB);
  const user = c.get('user');
  if (!user) {
    const demo = getDemoDashboardData();
    return c.json({
      statusDistribution: demo.statusData,
      executionTrend: demo.trendData,
      summary: {
        totalTestCases: demo.summary.totalTestCases,
        totalTestSuites: demo.summary.totalTestSuites,
        totalTestRuns: demo.summary.totalTestRuns,
      },
    });
  }
  
  try {
    const caseScope = readableWhere(testCases.id, testCases.orgId, testCases.visibility, testCases.authorId, user, 'test_case');
    const suiteScope = readableWhere(testSuites.id, testSuites.orgId, testSuites.visibility, testSuites.createdBy, user, 'test_suite');
    const runsScope = entryScope(user);
    const [testCaseCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(testCases)
      .where(caseScope);
    
    const [testSuiteCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(testSuites)
      .where(suiteScope);
    
    const [testRunCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(testRunEntries)
      .where(runsScope);
    
    const statusDistribution = await db
      .select({
        status: testRunEntries.status,
        count: sql<number>`count(*)`,
      })
      .from(testRunEntries)
      .where(runsScope)
      .groupBy(testRunEntries.status);
    
    const thirtyDaysAgo = format(subDays(new Date(), 30), 'yyyy-MM-dd');
    
    const executionTrend = await db
      .select({
        date: sql<string>`date(${testRunEntries.executedAt})`,
        count: sql<number>`count(*)`,
      })
      .from(testRunEntries)
      .where(and(runsScope, gte(testRunEntries.executedAt, thirtyDaysAgo)))
      .groupBy(sql`date(${testRunEntries.executedAt})`)
      .orderBy(sql`date(${testRunEntries.executedAt})`);
    
    // Set cache headers for edge caching (5 min cache, 2.5 min stale-while-revalidate)
    setCacheHeaders(c, CacheTTL.DASHBOARD_STATS, { 
      staleWhileRevalidate: Math.floor(CacheTTL.DASHBOARD_STATS / 2) 
    });
    
    return c.json({
      statusDistribution: statusDistribution.map(s => ({
        status: s.status || 'Not Run',
        count: Number(s.count),
      })),
      executionTrend: executionTrend.map(e => ({
        date: e.date ? format(new Date(e.date), 'MMM d') : 'Unknown',
        count: Number(e.count),
      })),
      summary: {
        totalTestCases: Number(testCaseCount?.count || 0),
        totalTestSuites: Number(testSuiteCount?.count || 0),
        totalTestRuns: Number(testRunCount?.count || 0),
      },
    });
  } catch (error) {
    console.error('Get dashboard stats error:', error);
    return c.json({ error: 'Failed to fetch dashboard stats' }, 500);
  }
});

export { dashboardRoutes };

