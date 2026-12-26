import type { Context } from 'hono';
import type { Bindings } from '../../types';
import { Layout } from '../../components/Layout';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { createDb } from '../../db';
import { testCases, testSuites, testRunEntries, requirements } from '../../db/schema';
import { sql, gte, and } from 'drizzle-orm';
import { format, subDays } from 'date-fns';
import { entryScope, orgEq, readableWhere } from '../../lib/access';
import { getDemoDashboardData } from '../../lib/guest-demo';

const icons = {
  folder: `<svg class="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/></svg>`,
  play: `<svg class="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
  check: `<svg class="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
  trend: `<svg class="w-8 h-8 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"/></svg>`,
  login: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1"/></svg>`,
  requirements: `<svg class="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/></svg>`,
};

export async function dashboardPage(c: Context<{ Bindings: Bindings }>) {
  const user = c.get('user');
  const db = createDb(c.env.DB);
  
  let stats: {
    totalTestCases: number;
    totalTestSuites: number;
    totalTestRuns: number;
    totalRequirements: number;
  };
  let statusData: Array<{ status: string; count: number }>;
  let trendData: Array<{ date: string; count: number }>;

  if (!user) {
    const demo = getDemoDashboardData();
    stats = demo.summary;
    statusData = demo.statusData;
    trendData = demo.trendData;
  } else {
    // Get statistics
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

    const [requirementCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(requirements)
      .where(orgEq(requirements.orgId, user));
    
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
    
    stats = {
      totalTestCases: Number(testCaseCount?.count || 0),
      totalTestSuites: Number(testSuiteCount?.count || 0),
      totalTestRuns: Number(testRunCount?.count || 0),
      totalRequirements: Number(requirementCount?.count || 0),
    };
    
    statusData = statusDistribution.map(s => ({
      status: s.status || 'Not Run',
      count: Number(s.count),
    }));
    
    trendData = executionTrend.map(e => ({
      date: e.date ? format(new Date(e.date), 'MMM d') : 'Unknown',
      count: Number(e.count),
    }));
  }
  
  const summaryCards = [
    { title: 'Total Test Cases', value: stats.totalTestCases, icon: icons.folder, color: 'from-primary-500 to-primary-600', link: '/test-plan' },
    { title: 'Requirements', value: stats.totalRequirements, icon: icons.requirements, color: 'from-warning-500 to-warning-600', link: '/requirements' },
    { title: 'Test Suites', value: stats.totalTestSuites, icon: icons.play, color: 'from-secondary-500 to-secondary-600', link: '/test-plan' },
    { title: 'Test Runs', value: stats.totalTestRuns, icon: icons.check, color: 'from-success-500 to-success-600', link: '/test-run' },
  ];
  
  return c.html(
    <Layout user={user} currentPath="/dashboard" title="Dashboard">
      <div class="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
        {/* Header */}
        <div class="mb-6 lg:mb-8">
          <h1 class="text-2xl sm:text-3xl font-bold text-neutral-900 mb-1 sm:mb-2">Dashboard</h1>
          <p class="text-sm sm:text-base text-neutral-600">
            Overview of your test case management system
          </p>
        </div>

        {/* Guest Mode Banner */}
        {!user && (
          <Card className="mb-4 sm:mb-6 border-primary-200 bg-primary-50">
            <div class="flex flex-col sm:flex-row items-start gap-3 sm:gap-4">
              <div class="flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 bg-primary-100 rounded-xl flex items-center justify-center">
                <span class="text-primary-600 scale-75 sm:scale-100" dangerouslySetInnerHTML={{ __html: icons.check }} />
              </div>
              <div class="flex-1">
                <h3 class="text-base sm:text-lg font-semibold text-primary-900 mb-1 sm:mb-2">
                  Welcome to TestCase Pro!
                </h3>
                <p class="text-sm sm:text-base text-primary-800 mb-3 sm:mb-4">
                  You're exploring a <strong>sample CloudShop QA workspace</strong> in read-only guest mode. Browse requirements, test plans, test runs, and reports freely — sign in or create a free account to manage your own workspace.
                </p>
                <div class="flex flex-wrap gap-2 sm:gap-3">
                  <Button variant="primary" href="/auth/signin" icon={icons.login}>
                    Sign In
                  </Button>
                  <Button variant="ghost" href="/auth/signup">
                    Create Account
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Summary Cards - 2 columns on mobile, 4 on desktop */}
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6 mb-6 lg:mb-8">
          {summaryCards.map((card, index) => (
            <a 
              href={card.link} 
              key={card.title} 
              class="block transform hover:-translate-y-1 hover:shadow-medium active:translate-y-0 transition-all duration-300 rounded-xl"
            >
              <Card padding={false} className="h-full hover:border-primary-300 transition-colors">
                <div class="p-4 sm:p-6">
                  <div class="flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <p class="text-xs sm:text-sm text-neutral-600 mb-0.5 sm:mb-1 truncate">{card.title}</p>
                      <p class="text-2xl sm:text-3xl font-bold text-neutral-900">{card.value}</p>
                    </div>
                    <div class={`flex-shrink-0 w-10 h-10 sm:w-14 sm:h-14 bg-gradient-to-br ${card.color} rounded-lg sm:rounded-xl flex items-center justify-center shadow-medium`}>
                      <span class="scale-75 sm:scale-100" dangerouslySetInnerHTML={{ __html: card.icon }} />
                    </div>
                  </div>
                </div>
              </Card>
            </a>
          ))}
        </div>

        {/* Charts - Stacked on mobile */}
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
          {/* Status Distribution */}
          <Card title="Test Status Overview" subtitle="Distribution by test results">
            {statusData.length > 0 ? (
              <div class="chart-container">
                <canvas id="statusChart"></canvas>
              </div>
            ) : (
              <div class="h-48 sm:h-64 flex items-center justify-center text-neutral-500 text-sm">
                No test run data available
              </div>
            )}
          </Card>

          {/* Execution Trend */}
          <Card title="Execution Trend" subtitle="Tests executed in the last 30 days">
            {trendData.length > 0 ? (
              <div class="chart-container">
                <canvas id="trendChart"></canvas>
              </div>
            ) : (
              <div class="h-48 sm:h-64 flex items-center justify-center text-neutral-500 text-sm">
                No execution trend data available
              </div>
            )}
          </Card>
        </div>

        {/* Welcome Message */}
        {stats.totalTestCases === 0 && (
          <Card className="mt-4 lg:mt-6">
            <div class="text-center py-6 sm:py-8">
              <div class="w-12 h-12 sm:w-16 sm:h-16 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-3 sm:mb-4">
                <span class="text-primary-600 scale-75 sm:scale-100" dangerouslySetInnerHTML={{ __html: icons.trend }} />
              </div>
              <h3 class="text-lg sm:text-xl font-semibold text-neutral-900 mb-2">
                Welcome to TestCase Pro!
              </h3>
              <p class="text-sm sm:text-base text-neutral-600 mb-4 sm:mb-6 max-w-md mx-auto px-4">
                Get started by creating your first test case in the Test Plan section.
              </p>
            </div>
          </Card>
        )}
      </div>

      {/* Chart.js Initialization */}
      <script dangerouslySetInnerHTML={{ __html: `
        document.addEventListener('DOMContentLoaded', function() {
          const statusData = ${JSON.stringify(statusData)};
          const trendData = ${JSON.stringify(trendData)};
          
          const statusColors = {
            'Passed': '#22c55e',
            'Failed': '#ef4444',
            'Blocked': '#f59e0b',
            'Not Run': '#a3a3a3',
            'In Progress': '#3b82f6',
            'Hold': '#f59e0b',
            'Invalid': '#737373',
          };
          
          // Status Chart
          if (statusData.length > 0) {
            const statusCtx = document.getElementById('statusChart');
            if (statusCtx) {
              const statusChart = new Chart(statusCtx, {
                type: 'doughnut',
                data: {
                  labels: statusData.map(d => d.status),
                  datasets: [{
                    data: statusData.map(d => d.count),
                    backgroundColor: statusData.map(d => statusColors[d.status] || '#a3a3a3'),
                    borderWidth: 0,
                  }]
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: false,
                  onClick: (event, elements) => {
                    if (elements && elements.length > 0) {
                      const elementIndex = elements[0].index;
                      const label = statusChart.data.labels[elementIndex];
                      window.location.href = '/test-run?status=' + encodeURIComponent(label);
                    }
                  },
                  onHover: (event, chartElement) => {
                    event.native.target.style.cursor = chartElement[0] ? 'pointer' : 'default';
                  },
                  plugins: {
                    legend: {
                      position: 'bottom',
                    }
                  }
                }
              });
            }
          }
          
          // Trend Chart
          if (trendData.length > 0) {
            const trendCtx = document.getElementById('trendChart');
            if (trendCtx) {
              new Chart(trendCtx, {
                type: 'line',
                data: {
                  labels: trendData.map(d => d.date),
                  datasets: [{
                    label: 'Executions',
                    data: trendData.map(d => d.count),
                    borderColor: '#0ea5e9',
                    backgroundColor: 'rgba(14, 165, 233, 0.1)',
                    fill: true,
                    tension: 0.4,
                  }]
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: {
                      display: false,
                    }
                  },
                  scales: {
                    y: {
                      beginAtZero: true,
                    }
                  }
                }
              });
            }
          }
        });
      `}} />
    </Layout>
  );
}

