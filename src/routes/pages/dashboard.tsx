import type { Context } from 'hono';
import type { Bindings } from '../../types';
import { Layout } from '../../components/Layout';
import { Card } from '../../components/Card';
import { createDb } from '../../db';
import { testCases, testSuites, testRunEntries, requirements } from '../../db/schema';
import { sql, gte, and, desc, eq } from 'drizzle-orm';
import { format, subDays } from 'date-fns';
import { entryScope, orgEq, readableWhere } from '../../lib/access';
import { getDemoDashboardData, getDemoSuitesWithStats } from '../../lib/guest-demo';

interface SuiteSummary {
  id: number;
  title: string;
  status: string;
  passed: number;
  failed: number;
  blocked: number;
  total: number;
}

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
  let recentSuites: SuiteSummary[] = [];

  if (!user) {
    const demo = getDemoDashboardData();
    stats = demo.summary;
    statusData = demo.statusData;
    trendData = demo.trendData;
    recentSuites = getDemoSuitesWithStats().map((s) => ({
      id: s.id,
      title: s.title,
      status: s.status,
      passed: s.stats.passed,
      failed: s.stats.failed,
      blocked: s.stats.blocked,
      total: s.stats.total,
    }));
  } else {
    const caseScope = readableWhere(testCases.id, testCases.orgId, testCases.visibility, testCases.authorId, user, 'test_case');
    const suiteScope = readableWhere(testSuites.id, testSuites.orgId, testSuites.visibility, testSuites.createdBy, user, 'test_suite');
    const runsScope = entryScope(user);

    const [testCaseCount] = await db.select({ count: sql<number>`count(*)` }).from(testCases).where(caseScope);
    const [testSuiteCount] = await db.select({ count: sql<number>`count(*)` }).from(testSuites).where(suiteScope);
    const [testRunCount] = await db.select({ count: sql<number>`count(*)` }).from(testRunEntries).where(runsScope);
    const [requirementCount] = await db.select({ count: sql<number>`count(*)` }).from(requirements).where(orgEq(requirements.orgId, user));

    const statusDistribution = await db
      .select({ status: testRunEntries.status, count: sql<number>`count(*)` })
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

    const dbSuites = await db
      .select()
      .from(testSuites)
      .where(suiteScope)
      .orderBy(desc(testSuites.createdAt))
      .limit(5);

    recentSuites = await Promise.all(
      dbSuites.map(async (suite) => {
        const rows = await db
          .select({ status: testRunEntries.status, count: sql<number>`count(*)` })
          .from(testRunEntries)
          .where(and(eq(testRunEntries.testSuiteId, suite.id), runsScope))
          .groupBy(testRunEntries.status);
        const total = rows.reduce((acc, r) => acc + Number(r.count), 0);
        const passed = Number(rows.find((r) => r.status === 'Passed')?.count || 0);
        const failed = Number(rows.find((r) => r.status === 'Failed')?.count || 0);
        const blocked = Number(rows.find((r) => r.status === 'Blocked')?.count || 0);
        return {
          id: suite.id,
          title: suite.title,
          status: suite.status || 'In Progress',
          passed,
          failed,
          blocked,
          total,
        };
      }),
    );

    stats = {
      totalTestCases: Number(testCaseCount?.count || 0),
      totalTestSuites: Number(testSuiteCount?.count || 0),
      totalTestRuns: Number(testRunCount?.count || 0),
      totalRequirements: Number(requirementCount?.count || 0),
    };
    statusData = statusDistribution.map((s) => ({
      status: s.status || 'Not Run',
      count: Number(s.count),
    }));
    trendData = executionTrend.map((e) => ({
      date: e.date ? format(new Date(e.date), 'MMM d') : 'Unknown',
      count: Number(e.count),
    }));
  }

  const totalExec = statusData.reduce((sum, s) => sum + s.count, 0);
  const passedExec = statusData.find((s) => s.status === 'Passed')?.count || 0;
  const failedExec = statusData.find((s) => s.status === 'Failed')?.count || 0;
  const passRate = totalExec > 0 ? Math.round((passedExec / totalExec) * 100) : 0;

  const summaryCards = [
    {
      title: 'Test Cases',
      value: stats.totalTestCases,
      meta: `${stats.totalRequirements} linked requirements`,
      icon: 'folder_open',
      iconClass: 'bg-primary-tint text-primary dark:bg-dark-surface-subtle dark:text-blue-400',
      link: '/test-plan',
    },
    {
      title: 'Pass Rate',
      value: `${passRate}%`,
      meta: `${passedExec} passed · ${failedExec} failed`,
      icon: 'verified',
      iconClass: 'bg-passed-bg text-on-passed-bg dark:bg-emerald-950/60 dark:text-emerald-300',
      link: '/reports',
    },
    {
      title: 'Test Suites',
      value: stats.totalTestSuites,
      meta: 'Active & completed cycles',
      icon: 'layers',
      iconClass: 'bg-retest-bg text-on-retest-bg dark:bg-violet-950/60 dark:text-violet-300',
      link: '/test-run',
    },
    {
      title: 'Executed Runs',
      value: stats.totalTestRuns,
      meta: `${totalExec} total recorded results`,
      icon: 'play_circle',
      iconClass: 'bg-blocked-bg text-on-blocked-bg dark:bg-amber-950/60 dark:text-amber-300',
      link: '/test-run',
    },
  ];

  return c.html(
    <Layout user={user} currentPath="/dashboard" title="Dashboard">
      <div class="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
        {/* Page Header */}
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 class="text-[22px] sm:text-[24px] font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              Dashboard
            </h1>
            <p class="text-[13px] text-light-on-surface-secondary dark:text-dark-on-surface-secondary mt-0.5">
              Release readiness, execution health, and recent QA activity
            </p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <a
              href="/reports"
              class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:bg-light-surface-subtle dark:hover:bg-dark-surface-subtle text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface transition-colors"
            >
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">bar_chart</span>
              <span>View Reports</span>
            </a>
            {user && (
              <a
                href="/test-run/create"
                class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary hover:bg-primary-hover text-white text-[13px] font-medium transition-colors"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">play_arrow</span>
                <span>New Test Run</span>
              </a>
            )}
          </div>
        </div>

        {/* Guest Preview Banner */}
        {!user && (
          <div class="rounded-lg border border-primary-200 dark:border-blue-900/60 bg-primary-tint dark:bg-blue-950/30 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-start gap-3">
              <span class="w-8 h-8 rounded-md bg-primary text-white flex items-center justify-center shrink-0 mt-0.5">
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">visibility</span>
              </span>
              <div>
                <p class="text-[13px] font-semibold text-light-on-surface dark:text-white">
                  Exploring the sample CloudShop QA workspace (Read-only Guest Mode)
                </p>
                <p class="text-[12px] text-light-on-surface-secondary dark:text-dark-on-surface-secondary mt-0.5">
                  Browse requirements, test plans, execution runs, and reports freely. Sign in to create your own workspace.
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <a
                href="/auth/signin"
                class="inline-flex items-center justify-center h-8 px-3 rounded-md bg-primary hover:bg-primary-hover text-white text-[12px] font-medium transition-colors"
              >
                Sign In
              </a>
              <a
                href="/auth/signup"
                class="inline-flex items-center justify-center h-8 px-3 rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:bg-light-surface-subtle text-[12px] font-medium text-light-on-surface dark:text-white transition-colors"
              >
                Create Account
              </a>
            </div>
          </div>
        )}

        {/* KPI Stat Cards */}
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {summaryCards.map((card) => (
            <a
              key={card.title}
              href={card.link}
              class="group block bg-light-surface dark:bg-dark-surface rounded-lg border border-light-border dark:border-dark-border hover:border-primary/50 p-4 transition-colors"
            >
              <div class="flex items-center justify-between gap-2 mb-2.5">
                <span class="text-[12px] font-medium text-light-on-surface-secondary dark:text-dark-on-surface-secondary truncate">
                  {card.title}
                </span>
                <span class={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${card.iconClass}`}>
                  <span class="material-symbols-outlined text-[16px]" aria-hidden="true">{card.icon}</span>
                </span>
              </div>
              <p class="text-[26px] leading-tight font-bold tracking-tight tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {card.value}
              </p>
              <p class="text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted mt-1 truncate">
                {card.meta}
              </p>
            </a>
          ))}
        </div>

        {/* Analytics Row */}
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-5" title="Test Status Overview" subtitle="Click any segment to filter test runs">
            {statusData.length > 0 ? (
              <div class="chart-container">
                <canvas id="statusChart"></canvas>
              </div>
            ) : (
              <div class="h-56 flex items-center justify-center text-light-on-surface-muted text-[13px]">
                No test run data available
              </div>
            )}
          </Card>

          <Card className="lg:col-span-7" title="Execution Trend" subtitle="Daily test executions over the last 30 days">
            {trendData.length > 0 ? (
              <div class="chart-container">
                <canvas id="trendChart"></canvas>
              </div>
            ) : (
              <div class="h-56 flex items-center justify-center text-light-on-surface-muted text-[13px]">
                No execution trend data available
              </div>
            )}
          </Card>
        </div>

        {/* Recent Test Suites Table */}
        <Card title="Recent Test Suites" subtitle="Live execution progress across active and completed suites" padding={false}>
          {recentSuites.length > 0 ? (
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-light-border dark:border-dark-border bg-light-background/60 dark:bg-dark-background/40 text-[11px] uppercase tracking-wider font-semibold text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    <th class="px-4 sm:px-5 py-2.5">Suite</th>
                    <th class="px-4 py-2.5">Status</th>
                    <th class="px-4 py-2.5 hidden sm:table-cell">Progress</th>
                    <th class="px-4 sm:px-5 py-2.5 text-right">Pass Rate</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-light-border dark:divide-dark-border text-[13px]">
                  {recentSuites.map((suite) => {
                    const rate = suite.total > 0 ? Math.round((suite.passed / suite.total) * 100) : 0;
                    const pPct = suite.total > 0 ? (suite.passed / suite.total) * 100 : 0;
                    const fPct = suite.total > 0 ? (suite.failed / suite.total) * 100 : 0;
                    const bPct = suite.total > 0 ? (suite.blocked / suite.total) * 100 : 0;
                    const isDone = suite.status === 'Completed';
                    return (
                      <tr key={suite.id} class="hover:bg-light-background/70 dark:hover:bg-dark-surface-subtle/50 transition-colors">
                        <td class="px-4 sm:px-5 py-3">
                          <a href={`/test-run/${suite.id}`} class="font-medium text-light-on-surface dark:text-dark-on-surface hover:text-primary transition-colors">
                            {suite.title}
                          </a>
                          <p class="text-[11px] font-mono text-light-on-surface-muted mt-0.5 tabular-nums">
                            {suite.passed} passed · {suite.failed} failed · {suite.total} total
                          </p>
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span class={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            isDone
                              ? 'bg-passed-bg text-on-passed-bg dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-primary-tint text-primary dark:bg-blue-950/60 dark:text-blue-300'
                          }`}>
                            {suite.status}
                          </span>
                        </td>
                        <td class="px-4 py-3 hidden sm:table-cell w-48">
                          <div class="h-2 rounded-full bg-light-surface-subtle dark:bg-dark-surface-subtle overflow-hidden flex">
                            {pPct > 0 && <div class="bg-passed h-full" style={`width:${pPct}%`}></div>}
                            {fPct > 0 && <div class="bg-failed h-full" style={`width:${fPct}%`}></div>}
                            {bPct > 0 && <div class="bg-blocked h-full" style={`width:${bPct}%`}></div>}
                          </div>
                        </td>
                        <td class="px-4 sm:px-5 py-3 text-right font-mono text-[13px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                          {rate}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div class="py-10 text-center text-[13px] text-light-on-surface-muted">
              No test suites yet. Create a test suite from Test Runs to start tracking execution.
            </div>
          )}
        </Card>
      </div>

      {/* Chart.js Initialization */}
      <script dangerouslySetInnerHTML={{ __html: `
        document.addEventListener('DOMContentLoaded', function() {
          const statusData = ${JSON.stringify(statusData)};
          const trendData = ${JSON.stringify(trendData)};
          const isDark = document.documentElement.classList.contains('dark');
          const tickColor = isDark ? '#94A3B8' : '#64748B';
          const gridColor = isDark ? '#1E293B' : '#F1F5F9';

          const statusColors = {
            'Passed': '#16A34A',
            'Failed': '#DC2626',
            'Blocked': '#D97706',
            'Not Run': '#64748B',
            'In Progress': '#2563EB',
            'Retest': '#7C3AED',
            'Hold': '#D97706',
            'Invalid': '#94A3B8',
          };

          if (statusData.length > 0) {
            const statusCtx = document.getElementById('statusChart');
            if (statusCtx) {
              const statusChart = new Chart(statusCtx, {
                type: 'doughnut',
                data: {
                  labels: statusData.map(d => d.status),
                  datasets: [{
                    data: statusData.map(d => d.count),
                    backgroundColor: statusData.map(d => statusColors[d.status] || '#64748B'),
                    borderWidth: 2,
                    borderColor: isDark ? '#111827' : '#FFFFFF',
                  }]
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: false,
                  cutout: '66%',
                  onClick: (event, elements) => {
                    if (elements && elements.length > 0) {
                      const label = statusChart.data.labels[elements[0].index];
                      window.location.href = '/test-run?status=' + encodeURIComponent(label);
                    }
                  },
                  onHover: (event, el) => {
                    event.native.target.style.cursor = el[0] ? 'pointer' : 'default';
                  },
                  plugins: {
                    legend: {
                      position: 'bottom',
                      labels: { color: tickColor, usePointStyle: true, padding: 14, font: { family: 'Inter', size: 12 } }
                    }
                  }
                }
              });
            }
          }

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
                    borderColor: '#2563EB',
                    backgroundColor: 'rgba(37, 99, 235, 0.08)',
                    pointBackgroundColor: '#2563EB',
                    pointRadius: 3,
                    borderWidth: 2,
                    fill: true,
                    tension: 0.35,
                  }]
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                  scales: {
                    x: { ticks: { color: tickColor, font: { size: 11 } }, grid: { display: false } },
                    y: { beginAtZero: true, ticks: { color: tickColor, precision: 0, font: { size: 11 } }, grid: { color: gridColor } }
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
