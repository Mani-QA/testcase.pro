import type { Context } from 'hono';
import type { Bindings } from '../../types';
import { Layout } from '../../components/Layout';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { StatusBadge } from '../../components/StatusBadge';
import { TestSuiteCard } from '../../components/TestSuiteCard';
import { createDb } from '../../db';
import { testSuites, testRunEntries, testCases, testCaseSteps, testRunStepResults, users, testRuns } from '../../db/schema';
import { and, desc, eq, sql } from 'drizzle-orm';
import { generateTestCaseId, formatDate } from '../../lib/utils';
import { entryScope, readableWhere } from '../../lib/access';
import { demoFormalRuns, getDemoSuiteDetail, getDemoSuitesWithStats } from '../../lib/guest-demo';

const icons = {
  plus: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>`,
  play: `<svg class="w-16 h-16 text-neutral-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
};

export async function testRunListPage(c: Context<{ Bindings: Bindings }>) {
  const user = c.get('user');
  const db = createDb(c.env.DB);
  const statusFilter = c.req.query('status') || '';
  const formalRuns = !user
    ? demoFormalRuns
    : await db.select().from(testRuns).where(
      readableWhere(testRuns.id, testRuns.orgId, testRuns.visibility, testRuns.createdBy, user, 'test_run'),
    ).orderBy(desc(testRuns.createdAt));
  
  let suitesWithStats;
  if (!user) {
    suitesWithStats = getDemoSuitesWithStats();
  } else {
    // Get all test suites with stats
    const suites = await db
      .select({
        suite: testSuites,
        creator: users,
      })
      .from(testSuites)
      .leftJoin(users, eq(testSuites.createdBy, users.id))
      .where(readableWhere(testSuites.id, testSuites.orgId, testSuites.visibility, testSuites.createdBy, user, 'test_suite'))
      .orderBy(sql`${testSuites.createdAt} DESC`);
    
    suitesWithStats = await Promise.all(
      suites.map(async ({ suite, creator }) => {
        const stats = await db
          .select({
            status: testRunEntries.status,
            count: sql<number>`count(*)`,
          })
          .from(testRunEntries)
          .where(and(eq(testRunEntries.testSuiteId, suite.id), entryScope(user)))
          .groupBy(testRunEntries.status);
        
        const total = stats.reduce((sum, s) => sum + Number(s.count), 0);
        const passed = Number(stats.find(s => s.status === 'Passed')?.count || 0);
        const failed = Number(stats.find(s => s.status === 'Failed')?.count || 0);
        const blocked = Number(stats.find(s => s.status === 'Blocked')?.count || 0);
        const notRun = Number(stats.find(s => s.status === 'Not Run')?.count || 0);
        
        return {
          ...suite,
          creator: creator ? { id: creator.id, fullName: creator.fullName, email: creator.email } : null,
          stats: { total, passed, failed, blocked, notRun },
        };
      })
    );
  }

  if (statusFilter) {
    suitesWithStats = suitesWithStats.filter(s => {
      if (statusFilter === 'Passed') return s.stats.passed > 0;
      if (statusFilter === 'Failed') return s.stats.failed > 0;
      if (statusFilter === 'Blocked') return s.stats.blocked > 0;
      if (statusFilter === 'Not Run') return s.stats.notRun > 0;
      return true;
    });
  }
  
  const canEdit = !!user;
  const runState = "{ open: false, title: '', visibility: 'public', saving: false, members: [], access: {}, async loadMembers() { const response = await fetch('/api/org/members'); if (response.ok) this.members = await response.json(); }, isGranted(id) { return !!this.access[String(id)]; }, toggleMember(id) { const key = String(id); const next = Object.assign({}, this.access); if (next[key]) delete next[key]; else next[key] = 'read'; this.access = next; }, setLevel(id, level) { this.access = Object.assign({}, this.access, { [String(id)]: level }); }, memberGrants() { const access = this.access; if (this.visibility !== 'private') return []; return Object.keys(access).map(function (id) { return { userId: Number(id), permissionLevel: access[id] }; }); }, async saveRun() { this.saving = true; const response = await fetch('/api/execution-runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: this.title, visibility: this.visibility, testCaseIds: [], memberAccess: this.memberGrants() }) }); this.saving = false; if (response.ok) { window.showToast('Run created'); window.location.reload(); } else { const error = await response.json(); window.showToast(error.error || 'Could not create run', 'error'); } } }";
  
  return c.html(
    <Layout user={user} currentPath="/test-run" title="Test Runs">
      <div class="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
        {/* Header */}
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 class="text-[22px] sm:text-[24px] font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              Test Runs
            </h1>
            <p class="text-[13px] text-light-on-surface-secondary dark:text-dark-on-surface-secondary mt-0.5">
              Execute, monitor, and track QA test suites and release cycles
            </p>
          </div>

          {canEdit && (
            <a
              href="/test-run/create"
              class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary hover:bg-primary-hover text-white text-[13px] font-medium transition-colors flex-shrink-0"
            >
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
              <span>New Test Suite</span>
            </a>
          )}
        </div>

        {/* Status Filter Chips */}
        <div class="flex flex-wrap items-center gap-1.5">
          {['', 'Passed', 'Failed', 'Blocked', 'Not Run'].map((st) => {
            const active = statusFilter === st;
            const href = st ? `/test-run?status=${encodeURIComponent(st)}` : '/test-run';
            return (
              <a
                key={st || 'all'}
                href={href}
                class={`inline-flex items-center h-8 px-3 rounded-full text-[12px] font-medium border transition-colors ${
                  active
                    ? 'bg-primary text-white border-primary'
                    : 'bg-light-surface dark:bg-dark-surface text-light-on-surface-secondary dark:text-dark-on-surface-secondary border-light-border dark:border-dark-border hover:border-primary/40 hover:text-light-on-surface'
                }`}
              >
                {st || 'All Suites'}
              </a>
            );
          })}
        </div>

        {/* Tracked Formal Runs */}
        <div class="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-lg overflow-hidden" x-data={runState} x-init={canEdit ? 'loadMembers()' : undefined}>
          <div class="px-4 sm:px-5 py-3.5 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-3">
            <div>
              <h2 class="text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">Tracked Runs</h2>
              <p class="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {formalRuns.length} formal run record(s) for reporting and automation
              </p>
            </div>
            {canEdit && (
              <button type="button" class="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-light-border dark:border-dark-border text-[12px] font-medium text-primary hover:bg-primary-tint transition-colors" x-on:click="open = !open">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
                <span>New run</span>
              </button>
            )}
          </div>

          {formalRuns.length > 0 && (
            <div class="divide-y divide-light-border dark:divide-dark-border">
              {formalRuns.map((run: any) => (
                <div key={run.id} class="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px] hover:bg-light-background/70 dark:hover:bg-dark-surface-subtle/40 transition-colors">
                  <div class="flex flex-wrap items-center gap-2 min-w-0">
                    {run.visibility === 'private' && (
                      <span class="material-symbols-outlined text-[14px] text-light-on-surface-muted" title="Private" aria-hidden="true">lock</span>
                    )}
                    <span class="font-medium text-light-on-surface dark:text-dark-on-surface truncate">{run.title}</span>
                    {run.environment && (
                      <span class="inline-flex items-center px-2 py-0.5 rounded bg-light-surface-subtle dark:bg-dark-surface-subtle font-mono text-[11px] text-light-on-surface-secondary dark:text-dark-on-surface-secondary">
                        {run.environment}
                      </span>
                    )}
                    <StatusBadge status={run.status === 'completed' ? 'Completed' : run.status === 'active' ? 'In Progress' : (run.status || 'In Progress')} />
                  </div>
                  {(run.passedCount !== undefined) && (
                    <div class="flex items-center gap-3 font-mono text-[11px] tabular-nums text-light-on-surface-muted shrink-0">
                      <span class="text-on-passed-bg dark:text-emerald-300">{run.passedCount} pass</span>
                      <span class="text-on-failed-bg dark:text-red-300">{run.failedCount} fail</span>
                      <span class="text-on-blocked-bg dark:text-amber-300">{run.blockedCount} block</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {canEdit && (
            <div class="px-4 sm:px-5 pb-4">
              <form class="mt-3 flex flex-col sm:flex-row gap-2" x-show="open" x-cloak {...{"x-on:submit.prevent": "saveRun()"}}>
                <input class="flex-1 border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface rounded-md px-3 py-2 text-[13px]" placeholder="Run title" x-model="title" required />
                <select class="border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface rounded-md px-3 py-2 text-[13px]" x-model="visibility" aria-label="Run visibility">
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
                <button type="submit" class="px-3.5 py-2 bg-primary hover:bg-primary-hover text-white rounded-md text-[13px] font-medium" x-bind:disabled="saving">Save</button>
              </form>
              <div class="mt-3 space-y-2" x-show="open && visibility === 'private'" x-cloak>
                <p class="text-xs text-light-on-surface-muted">People who can access this private run. Admins and managers always can.</p>
                <template x-for="member in members" x-bind:key="member.id">
                  <div class="flex flex-wrap items-center gap-2 text-sm">
                    <input type="checkbox" x-bind:checked="isGranted(member.id)" x-on:change="toggleMember(member.id)" />
                    <span x-text="(member.fullName || member.email) + ' (' + member.role + ')'"></span>
                    <select class="border border-light-border rounded-md px-2 py-1" x-show="isGranted(member.id)" x-on:change="setLevel(member.id, $event.target.value)" aria-label="Permission level">
                      <option value="read">Read</option>
                      <option value="write">Write</option>
                      <option value="manage">Manage</option>
                    </select>
                  </div>
                </template>
              </div>
            </div>
          )}
        </div>

        {/* Test Suites Grid */}
        <div id="test-suites-list">
          {suitesWithStats.length === 0 ? (
            <div class="bg-light-surface dark:bg-dark-surface rounded-lg border border-light-border dark:border-dark-border p-10 text-center">
              <div class="w-12 h-12 bg-light-surface-subtle dark:bg-dark-surface-subtle rounded-full flex items-center justify-center mx-auto mb-3">
                <span class="material-symbols-outlined text-[24px] text-light-on-surface-muted" aria-hidden="true">play_circle</span>
              </div>
              <h3 class="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface mb-1">
                No test suites match your filter
              </h3>
              <p class="text-[13px] text-light-on-surface-secondary dark:text-dark-on-surface-secondary mb-4 max-w-sm mx-auto">
                {statusFilter
                  ? 'Reset the active status filter to view all test suites.'
                  : canEdit
                    ? 'Create your first test suite to start executing and tracking test cases.'
                    : 'Sign in to create test suites.'}
              </p>
              {statusFilter ? (
                <a href="/test-run" class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary hover:bg-primary-hover text-white text-[13px] font-medium">
                  Clear Filter
                </a>
              ) : canEdit ? (
                <a href="/test-run/create" class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary hover:bg-primary-hover text-white text-[13px] font-medium">
                  <span class="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
                  Create Test Suite
                </a>
              ) : null}
            </div>
          ) : (
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {suitesWithStats.map((suite) => (
                <TestSuiteCard key={suite.id} suite={suite} canEdit={canEdit} />
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}

export async function testRunExecutePage(c: Context<{ Bindings: Bindings }>) {
  const user = c.get('user');
  const db = createDb(c.env.DB);
  const suiteId = parseInt(c.req.param('id'));
  
  const demoDetail = !user ? getDemoSuiteDetail(suiteId) : null;
  // Get suite with entries
  const [suite] = !user
    ? [demoDetail ? { suite: demoDetail.suite, creator: demoDetail.suite.creator } : undefined]
    : await db
      .select({
        suite: testSuites,
        creator: users,
      })
      .from(testSuites)
      .leftJoin(users, eq(testSuites.createdBy, users.id))
      .where(and(
        eq(testSuites.id, suiteId),
        readableWhere(testSuites.id, testSuites.orgId, testSuites.visibility, testSuites.createdBy, user, 'test_suite'),
      ))
      .limit(1);
  
  if (!suite) {
    return c.html(
      <Layout user={user} currentPath="/test-run" title="Test Suite Not Found">
        <div class="p-8 max-w-4xl mx-auto">
          <Card>
            <div class="text-center py-12">
              <h3 class="text-lg font-semibold text-neutral-900 mb-2">Test Suite Not Found</h3>
              <Button variant="primary" href="/test-run">Back to Test Runs</Button>
            </div>
          </Card>
        </div>
      </Layout>
    );
  }
  
  let entriesWithSteps;
  let total: number;
  let passed: number;
  let failed: number;
  let blocked: number;
  let allSuitesWithStats: Array<{
    id: number;
    title: string;
    description: string | null;
    status: string | null;
    createdAt: string | null;
    stats: { total: number; passed: number; failed: number; blocked: number; notRun: number };
  }> = [];

  if (!user && demoDetail) {
    entriesWithSteps = demoDetail.entries;
    total = demoDetail.stats.total;
    passed = demoDetail.stats.passed;
    failed = demoDetail.stats.failed;
    blocked = demoDetail.stats.blocked;
    allSuitesWithStats = getDemoSuitesWithStats();
  } else {
    // Load sibling test suites for the wide-screen master-detail left rail
    const siblingSuites = await db
      .select()
      .from(testSuites)
      .where(readableWhere(testSuites.id, testSuites.orgId, testSuites.visibility, testSuites.createdBy, user, 'test_suite'))
      .orderBy(sql`${testSuites.createdAt} DESC`);
    allSuitesWithStats = await Promise.all(
      siblingSuites.map(async (s) => {
        const sStats = await db
          .select({ status: testRunEntries.status, count: sql<number>`count(*)` })
          .from(testRunEntries)
          .where(and(eq(testRunEntries.testSuiteId, s.id), entryScope(user)))
          .groupBy(testRunEntries.status);
        const sTotal = sStats.reduce((sum, row) => sum + Number(row.count), 0);
        return {
          id: s.id,
          title: s.title,
          description: s.description,
          status: s.status,
          createdAt: s.createdAt,
          stats: {
            total: sTotal,
            passed: Number(sStats.find((r) => r.status === 'Passed')?.count || 0),
            failed: Number(sStats.find((r) => r.status === 'Failed')?.count || 0),
            blocked: Number(sStats.find((r) => r.status === 'Blocked')?.count || 0),
            notRun: Number(sStats.find((r) => r.status === 'Not Run')?.count || 0),
          },
        };
      }),
    );

    // Get entries with test case details
    const entries = await db
      .select({
        entry: testRunEntries,
        testCase: testCases,
      })
      .from(testRunEntries)
      .leftJoin(testCases, eq(testRunEntries.testCaseId, testCases.id))
      .where(and(eq(testRunEntries.testSuiteId, suiteId), entryScope(user)));
    
    // Get steps and step results for each entry
    entriesWithSteps = await Promise.all(
      entries.map(async ({ entry, testCase }) => {
        const steps = testCase ? await db
          .select()
          .from(testCaseSteps)
          .where(eq(testCaseSteps.testCaseId, testCase.id))
          .orderBy(testCaseSteps.stepNumber) : [];
        
        const stepResults = await db
          .select()
          .from(testRunStepResults)
          .where(eq(testRunStepResults.testRunEntryId, entry.id))
          .orderBy(testRunStepResults.stepNumber);
        
        // Merge steps with their results
        const stepsWithResults = steps.map(step => {
          const result = stepResults.find(r => r.stepNumber === step.stepNumber);
          return {
            ...step,
            resultStatus: result?.status || 'Not Run',
            actualResult: result?.actualResult || '',
          };
        });
        
        return { entry, testCase, steps: stepsWithResults };
      })
    );
    
    // Get stats
    const stats = await db
      .select({
        status: testRunEntries.status,
        count: sql<number>`count(*)`,
      })
      .from(testRunEntries)
      .where(and(eq(testRunEntries.testSuiteId, suiteId), entryScope(user)))
      .groupBy(testRunEntries.status);
    
    total = stats.reduce((sum, s) => sum + Number(s.count), 0);
    passed = Number(stats.find(s => s.status === 'Passed')?.count || 0);
    failed = Number(stats.find(s => s.status === 'Failed')?.count || 0);
    blocked = Number(stats.find(s => s.status === 'Blocked')?.count || 0);
  }
  
  const canEdit = !!user;
  
  return c.html(
    <Layout user={user} currentPath="/test-run" title={suite.suite.title}>
      <div class="p-4 sm:p-6 max-w-[1600px] mx-auto">
        <div class="flex flex-col lg:flex-row gap-5 items-start">
          {/* Wide-screen Master Rail: Test Runs List */}
          <aside class="hidden lg:block w-[320px] xl:w-[350px] shrink-0 lg:sticky lg:top-[76px] max-h-[calc(100vh-96px)] overflow-y-auto scrollbar-thin space-y-3 pr-1" aria-label="Test suites list">
            <div class="flex items-center justify-between px-1 mb-1">
              <h2 class="text-[12px] font-semibold uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Test Suites ({allSuitesWithStats.length})
              </h2>
              <a href="/test-run" class="text-[12px] font-medium text-primary hover:underline">
                View all
              </a>
            </div>
            {allSuitesWithStats.map((item) => {
              const isSelected = item.id === suiteId;
              const itemExecuted = item.stats.passed + item.stats.failed + item.stats.blocked;
              const itemPct = item.stats.total > 0 ? Math.round((itemExecuted / item.stats.total) * 100) : 0;
              return (
                <a
                  key={item.id}
                  href={`/test-run/${item.id}`}
                  aria-current={isSelected ? 'true' : undefined}
                  class={`block rounded-lg border p-3.5 transition-colors ${
                    isSelected
                      ? 'bg-primary-tint/50 dark:bg-blue-950/30 border-primary ring-1 ring-primary/30'
                      : 'bg-light-surface dark:bg-dark-surface border-light-border dark:border-dark-border hover:border-primary/40'
                  }`}
                >
                  <div class="flex items-center justify-between gap-2 mb-1">
                    <span class={`text-[13px] font-semibold truncate ${isSelected ? 'text-primary dark:text-blue-300' : 'text-light-on-surface dark:text-dark-on-surface'}`}>
                      {item.title}
                    </span>
                    <StatusBadge status={item.status || 'In Progress'} />
                  </div>
                  {item.description && (
                    <p class="text-[12px] text-light-on-surface-secondary dark:text-dark-on-surface-secondary line-clamp-2 mb-2.5">
                      {item.description}
                    </p>
                  )}
                  <div class="bg-light-background dark:bg-dark-background border border-light-border/70 dark:border-dark-border rounded-md p-2.5 mb-2">
                    <div class="flex items-center justify-between mb-1.5">
                      <span class="text-[10px] font-semibold uppercase tracking-wider text-light-on-surface-muted">Execution Progress</span>
                      <span class="font-mono text-[11px] font-semibold tabular-nums text-primary">{itemPct}%</span>
                    </div>
                    <div class="h-1.5 bg-light-surface-subtle dark:bg-dark-surface-subtle rounded-full overflow-hidden flex mb-2">
                      {item.stats.passed > 0 && <div class="bg-passed h-full" style={`width: ${(item.stats.passed / item.stats.total) * 100}%`} />}
                      {item.stats.failed > 0 && <div class="bg-failed h-full" style={`width: ${(item.stats.failed / item.stats.total) * 100}%`} />}
                      {item.stats.blocked > 0 && <div class="bg-blocked h-full" style={`width: ${(item.stats.blocked / item.stats.total) * 100}%`} />}
                    </div>
                    <div class="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-light-on-surface-secondary dark:text-dark-on-surface-secondary">
                      <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-passed"></span>{item.stats.passed} passed</span>
                      <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-failed"></span>{item.stats.failed} failed</span>
                      <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-blocked"></span>{item.stats.blocked} blocked</span>
                      <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-untested/50"></span>{item.stats.notRun} untested</span>
                    </div>
                  </div>
                  <span class="text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">{formatDate(item.createdAt)}</span>
                </a>
              );
            })}
          </aside>

          {/* Right Detail Pane: Active Test Execution */}
          <div class="flex-1 min-w-0 w-full space-y-5">
            {/* Header */}
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted mb-1">
                  <a href="/test-run" class="hover:text-primary transition-colors">Test Runs</a>
                  <span>/</span>
                  <span class="text-light-on-surface dark:text-dark-on-surface truncate">{suite.suite.title}</span>
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <h1 class="text-[22px] sm:text-[24px] font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface truncate">
                    {suite.suite.title}
                  </h1>
                  <StatusBadge status={suite.suite.status || 'In Progress'} />
                </div>
                <p class="text-[12px] font-mono tabular-nums text-light-on-surface-secondary dark:text-dark-on-surface-secondary mt-1">
                  {passed + failed + blocked} of {total} executed · {total > 0 ? Math.round(((passed + failed + blocked) / total) * 100) : 0}% complete
                </p>
              </div>
              <a
                href="/test-run"
                class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:bg-light-surface-subtle dark:hover:bg-dark-surface-subtle text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface transition-colors shrink-0 self-start sm:self-auto"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
                <span>All Test Runs</span>
              </a>
            </div>

        {/* Execution Progress Card */}
        <Card>
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">Execution Progress</h3>
            <span class="font-mono text-[13px] font-semibold tabular-nums text-primary">
              {total > 0 ? Math.round(((passed + failed + blocked) / total) * 100) : 0}% Complete
            </span>
          </div>
          <div class="h-2.5 bg-light-surface-subtle dark:bg-dark-surface-subtle rounded-full overflow-hidden flex">
            {passed > 0 && (
              <div class="bg-passed h-full" style={`width: ${(passed / total) * 100}%`} />
            )}
            {failed > 0 && (
              <div class="bg-failed h-full" style={`width: ${(failed / total) * 100}%`} />
            )}
            {blocked > 0 && (
              <div class="bg-blocked h-full" style={`width: ${(blocked / total) * 100}%`} />
            )}
          </div>
          <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-3 sm:gap-6 mt-3.5 font-mono text-[12px] tabular-nums text-light-on-surface-secondary dark:text-dark-on-surface-secondary">
            <span class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-passed"></span>
              Passed: {passed}
            </span>
            <span class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-failed"></span>
              Failed: {failed}
            </span>
            <span class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-blocked"></span>
              Blocked: {blocked}
            </span>
            <span class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-untested/50"></span>
              Untested: {total - passed - failed - blocked}
            </span>
          </div>
        </Card>

        {/* Test Entries */}
        <div class="space-y-3">
          {entriesWithSteps.map(({ entry, testCase, steps }) => (
            <Card key={entry.id} padding={false} className="overflow-hidden">
              <div 
                x-data={`{ 
                  expanded: false, 
                  status: '${entry.status}', 
                  actualResult: '${(entry.actualResult || '').replace(/'/g, "\\'")}',
                  stepResults: ${JSON.stringify(steps.map(s => ({ stepNumber: s.stepNumber, status: s.resultStatus, actualResult: s.actualResult })))},
                  updateStep(stepNum, newStatus) {
                    const step = this.stepResults.find(s => s.stepNumber === stepNum);
                    if (step) step.status = newStatus;
                    this.saveStepResults();
                  },
                  updateStepResult(stepNum, result) {
                    const step = this.stepResults.find(s => s.stepNumber === stepNum);
                    if (step) step.actualResult = result;
                  },
                  saveStepResults() {
                    const allPassed = this.stepResults.every(s => s.status === 'Passed');
                    const anyFailed = this.stepResults.some(s => s.status === 'Failed');
                    const anyBlocked = this.stepResults.some(s => s.status === 'Blocked');
                    if (allPassed && this.stepResults.length > 0) this.status = 'Passed';
                    else if (anyFailed) this.status = 'Failed';
                    else if (anyBlocked) this.status = 'Blocked';
                    else if (this.stepResults.some(s => s.status !== 'Not Run')) this.status = 'In Progress';
                    
                    fetch('/api/test-runs/${entry.id}', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ 
                        status: this.status, 
                        actualResult: this.actualResult,
                        stepResults: this.stepResults.map(s => ({
                          stepNumber: s.stepNumber,
                          status: s.status,
                          actualResult: s.actualResult
                        }))
                      })
                    });
                  }
                }`}
                class="border-l-4"
                x-bind:class="{
                  'border-success-500': status === 'Passed',
                  'border-danger-500': status === 'Failed',
                  'border-warning-500': status === 'Blocked',
                  'border-primary-500': status === 'In Progress',
                  'border-neutral-300': status === 'Not Run',
                }"
              >
                <div class="p-3 sm:p-4">
                  <div class="flex items-start sm:items-center justify-between gap-2">
                    <div class="flex items-start sm:items-center gap-2 sm:gap-4 min-w-0 flex-1">
                      <button
                        type="button"
                        x-on:click="expanded = !expanded"
                        class="p-1 hover:bg-neutral-100 rounded flex-shrink-0 mt-0.5 sm:mt-0"
                      >
                        <svg 
                          class="w-4 h-4 sm:w-5 sm:h-5 text-neutral-400 transition-transform" 
                          x-bind:class="expanded ? 'rotate-90' : ''"
                          fill="none" 
                          stroke="currentColor" 
                          viewBox="0 0 24 24"
                        >
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                      <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-x-1 sm:gap-x-2 gap-y-0.5">
                          <span class="text-xs sm:text-sm font-mono text-primary-600">
                            {generateTestCaseId(testCase?.id || 0)}
                          </span>
                          <span class="hidden sm:inline text-neutral-400">-</span>
                          <span class="w-full sm:w-auto text-sm sm:text-base font-medium text-neutral-900 truncate">{testCase?.title}</span>
                        </div>
                        {steps.length > 0 && (
                          <span class="text-xs text-neutral-500 mt-0.5 block sm:hidden">
                            {steps.length} step{steps.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    
                    {/* Status badge */}
                    <div class="flex flex-col items-end gap-1 flex-shrink-0">
                      <span 
                        class="px-2 sm:px-3 py-1 sm:py-1.5 text-xs font-medium rounded-full"
                        x-bind:class="{
                          'bg-success-100 text-success-700': status === 'Passed',
                          'bg-danger-100 text-danger-700': status === 'Failed',
                          'bg-warning-100 text-warning-700': status === 'Blocked',
                          'bg-primary-100 text-primary-700': status === 'In Progress',
                          'bg-neutral-100 text-neutral-600': status === 'Not Run',
                        }"
                        x-text="status"
                      >{entry.status || 'Not Run'}</span>
                      {steps.length > 0 && (
                        <span class="hidden sm:block text-xs text-neutral-500">
                          {steps.length} step{steps.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                
                {/* Expanded Content */}
                <div x-show="expanded" x-collapse class="border-t border-neutral-200">
                  <div class="p-3 sm:p-4 bg-neutral-50">
                    {testCase?.description && (
                      <div class="mb-3 sm:mb-4">
                        <h4 class="text-xs sm:text-sm font-medium text-neutral-700 mb-1">Description</h4>
                        <p class="text-xs sm:text-sm text-neutral-600">{testCase.description}</p>
                      </div>
                    )}
                    
                    {testCase?.preConditions && (
                      <div class="mb-3 sm:mb-4">
                        <h4 class="text-xs sm:text-sm font-medium text-neutral-700 mb-1">Pre-Conditions</h4>
                        <p class="text-xs sm:text-sm text-neutral-600">{testCase.preConditions}</p>
                      </div>
                    )}
                    
                    {/* Test Steps */}
                    {steps.length > 0 && (
                      <div class="mb-3 sm:mb-4">
                        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-0 mb-3">
                          <h4 class="text-xs sm:text-sm font-medium text-neutral-700">Test Steps</h4>
                          {canEdit && (
                            <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
                              <span class="text-xs text-neutral-500 hidden sm:inline mr-1">Mark All:</span>
                              <button
                                type="button"
                                x-on:click="stepResults.forEach(s => s.status = 'Passed'); status = 'Passed'; saveStepResults()"
                                class="px-2 sm:px-3 py-1 sm:py-1.5 text-xs font-medium rounded-full transition-all duration-200 flex items-center gap-1"
                                style="background-color: #dcfce7; color: #15803d;"
                                x-bind:style="status === 'Passed' && 'background-color: #22c55e; color: white; box-shadow: 0 2px 4px rgba(34, 197, 94, 0.3);'"
                              >
                                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" x-show="status === 'Passed'">
                                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" />
                                </svg>
                                <span class="hidden sm:inline" x-text="status === 'Passed' ? 'Passed' : 'Pass All'">Pass All</span>
                                <span class="sm:hidden" x-text="status === 'Passed' ? '✓' : 'Pass'">Pass</span>
                              </button>
                              <button
                                type="button"
                                x-on:click="stepResults.forEach(s => s.status = 'Failed'); status = 'Failed'; saveStepResults()"
                                class="px-2 sm:px-3 py-1 sm:py-1.5 text-xs font-medium rounded-full transition-all duration-200 flex items-center gap-1"
                                style="background-color: #fee2e2; color: #b91c1c;"
                                x-bind:style="status === 'Failed' && 'background-color: #ef4444; color: white; box-shadow: 0 2px 4px rgba(239, 68, 68, 0.3);'"
                              >
                                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" x-show="status === 'Failed'">
                                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                                <span class="hidden sm:inline" x-text="status === 'Failed' ? 'Failed' : 'Fail'">Fail</span>
                                <span class="sm:hidden" x-text="status === 'Failed' ? '✗' : 'Fail'">Fail</span>
                              </button>
                              <button
                                type="button"
                                x-on:click="stepResults.forEach(s => s.status = 'Blocked'); status = 'Blocked'; saveStepResults()"
                                class="px-2 sm:px-3 py-1 sm:py-1.5 text-xs font-medium rounded-full transition-all duration-200 flex items-center gap-1"
                                style="background-color: #fef3c7; color: #b45309;"
                                x-bind:style="status === 'Blocked' && 'background-color: #f59e0b; color: white; box-shadow: 0 2px 4px rgba(245, 158, 11, 0.3);'"
                              >
                                <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 24 24" x-show="status === 'Blocked'">
                                  <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                                </svg>
                                <span class="hidden sm:inline" x-text="status === 'Blocked' ? 'Blocked' : 'Block'">Block</span>
                                <span class="sm:hidden" x-text="status === 'Blocked' ? '⏸' : 'Block'">Block</span>
                              </button>
                            </div>
                          )}
                        </div>
                        <div class="space-y-2 sm:space-y-3">
                          {steps.map((step, index) => (
                            <div 
                              key={step.id} 
                              class="bg-white rounded-lg border border-neutral-200 overflow-hidden"
                              x-bind:class={`{
                                '!border-success-300 !bg-success-50/30': stepResults[${index}]?.status === 'Passed',
                                '!border-danger-300 !bg-danger-50/30': stepResults[${index}]?.status === 'Failed',
                                '!border-warning-300 !bg-warning-50/30': stepResults[${index}]?.status === 'Blocked'
                              }`}
                            >
                              {/* Mobile: Stacked layout, Desktop: Side by side */}
                              <div class="flex flex-col sm:flex-row sm:items-stretch">
                                {/* Step Number - Horizontal bar on mobile, vertical on desktop */}
                                <div 
                                  class="flex sm:w-16 sm:px-2 sm:flex-shrink-0 items-center justify-between sm:justify-center p-2 sm:p-0 border-b sm:border-b-0 sm:border-r border-neutral-200 transition-all duration-200"
                                  style="background-color: #f8fafc;"
                                  x-bind:style={`{
                                    'background-color': stepResults[${index}]?.status === 'Passed' ? '#dcfce7' : stepResults[${index}]?.status === 'Failed' ? '#fee2e2' : stepResults[${index}]?.status === 'Blocked' ? '#fef3c7' : '#f8fafc'
                                  }`}
                                >
                                  <span 
                                    class="font-mono text-xs font-semibold whitespace-nowrap transition-colors"
                                    style="color: #475569;"
                                    x-bind:style={`{
                                      'color': stepResults[${index}]?.status === 'Passed' ? '#166534' : stepResults[${index}]?.status === 'Failed' ? '#991b1b' : stepResults[${index}]?.status === 'Blocked' ? '#92400e' : '#475569'
                                    }`}
                                  >
                                    Step {step.stepNumber}
                                  </span>
                                  
                                  {/* Mobile: Inline status buttons */}
                                  <div class="flex sm:hidden items-center gap-1">
                                    {canEdit ? (
                                      <>
                                        <button
                                          type="button"
                                          x-on:click={`updateStep(${step.stepNumber}, 'Passed')`}
                                          class="w-8 h-8 text-xs font-medium rounded-full transition-all duration-200 flex items-center justify-center"
                                          style="background-color: #dcfce7; color: #15803d;"
                                          x-bind:style={`stepResults[${index}]?.status === 'Passed' && 'background-color: #22c55e; color: white;'`}
                                        >
                                          ✓
                                        </button>
                                        <button
                                          type="button"
                                          x-on:click={`updateStep(${step.stepNumber}, 'Failed')`}
                                          class="w-8 h-8 text-xs font-medium rounded-full transition-all duration-200 flex items-center justify-center"
                                          style="background-color: #fee2e2; color: #b91c1c;"
                                          x-bind:style={`stepResults[${index}]?.status === 'Failed' && 'background-color: #ef4444; color: white;'`}
                                        >
                                          ✗
                                        </button>
                                        <button
                                          type="button"
                                          x-on:click={`updateStep(${step.stepNumber}, 'Blocked')`}
                                          class="w-8 h-8 text-xs font-medium rounded-full transition-all duration-200 flex items-center justify-center"
                                          style="background-color: #fef3c7; color: #b45309;"
                                          x-bind:style={`stepResults[${index}]?.status === 'Blocked' && 'background-color: #f59e0b; color: white;'`}
                                        >
                                          ⏸
                                        </button>
                                      </>
                                    ) : (
                                      <StatusBadge status={step.resultStatus || 'Not Run'} />
                                    )}
                                  </div>
                                </div>
                                
                                {/* Content */}
                                <div class="flex-1 p-2.5 sm:p-3">
                                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4 mb-2">
                                    <div>
                                      <div class="text-xs font-semibold text-neutral-500 uppercase tracking-wide mb-0.5 sm:mb-1">Action</div>
                                      <div class="text-xs sm:text-sm text-neutral-800">{step.action}</div>
                                    </div>
                                    <div>
                                      <div class="text-xs font-semibold text-neutral-500 uppercase tracking-wide mb-0.5 sm:mb-1">Expected Result</div>
                                      <div class="text-xs sm:text-sm text-neutral-600">{step.expectedResult || '-'}</div>
                                    </div>
                                  </div>
                                  
                                  {/* Actual Result */}
                                  {canEdit && (
                                    <div class="mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-neutral-100">
                                      <div class="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                                        <span class="text-xs font-medium text-neutral-400 whitespace-nowrap flex items-center gap-1">
                                          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                          </svg>
                                          Actual Result
                                        </span>
                                        <input
                                          type="text"
                                          placeholder="Enter actual result..."
                                          x-model={`stepResults[${index}].actualResult`}
                                          x-on:blur="saveStepResults()"
                                          class="w-full sm:flex-1 px-3 py-1.5 text-xs text-neutral-700 bg-neutral-50 border border-neutral-200 sm:border-0 rounded-lg sm:rounded-full focus:ring-2 focus:ring-primary-200 focus:bg-white placeholder-neutral-400"
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>
                                
                                {/* Desktop: Result Buttons - Hidden on mobile */}
                                <div class="hidden sm:flex w-24 flex-shrink-0 flex-col gap-1.5 p-2 border-l border-neutral-200 bg-neutral-50/30 justify-center">
                                  {canEdit ? (
                                    <>
                                      <button
                                        type="button"
                                        x-on:click={`updateStep(${step.stepNumber}, 'Passed')`}
                                        class="px-2.5 py-1 text-xs font-medium rounded-full transition-all duration-200 flex items-center justify-center gap-1"
                                        style="background-color: #dcfce7; color: #15803d;"
                                        x-bind:style={`stepResults[${index}]?.status === 'Passed' && 'background-color: #22c55e; color: white; box-shadow: 0 1px 3px rgba(34, 197, 94, 0.4);'`}
                                      >
                                        <svg 
                                          class="w-3 h-3" 
                                          fill="none" 
                                          stroke="currentColor" 
                                          viewBox="0 0 24 24"
                                          x-show={`stepResults[${index}]?.status === 'Passed'`}
                                        >
                                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" />
                                        </svg>
                                        <span x-text={`stepResults[${index}]?.status === 'Passed' ? 'Passed' : 'Pass'`}>Pass</span>
                                      </button>
                                      <button
                                        type="button"
                                        x-on:click={`updateStep(${step.stepNumber}, 'Failed')`}
                                        class="px-2.5 py-1 text-xs font-medium rounded-full transition-all duration-200 flex items-center justify-center gap-1"
                                        style="background-color: #fee2e2; color: #b91c1c;"
                                        x-bind:style={`stepResults[${index}]?.status === 'Failed' && 'background-color: #ef4444; color: white; box-shadow: 0 1px 3px rgba(239, 68, 68, 0.4);'`}
                                      >
                                        <svg 
                                          class="w-3 h-3" 
                                          fill="none" 
                                          stroke="currentColor" 
                                          viewBox="0 0 24 24"
                                          x-show={`stepResults[${index}]?.status === 'Failed'`}
                                        >
                                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                        <span x-text={`stepResults[${index}]?.status === 'Failed' ? 'Failed' : 'Fail'`}>Fail</span>
                                      </button>
                                      <button
                                        type="button"
                                        x-on:click={`updateStep(${step.stepNumber}, 'Blocked')`}
                                        class="px-2.5 py-1 text-xs font-medium rounded-full transition-all duration-200 flex items-center justify-center gap-1"
                                        style="background-color: #fef3c7; color: #b45309;"
                                        x-bind:style={`stepResults[${index}]?.status === 'Blocked' && 'background-color: #f59e0b; color: white; box-shadow: 0 1px 3px rgba(245, 158, 11, 0.4);'`}
                                      >
                                        <svg 
                                          class="w-3 h-3" 
                                          fill="currentColor" 
                                          viewBox="0 0 24 24"
                                          x-show={`stepResults[${index}]?.status === 'Blocked'`}
                                        >
                                          <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                                        </svg>
                                        <span x-text={`stepResults[${index}]?.status === 'Blocked' ? 'Blocked' : 'Block'`}>Block</span>
                                      </button>
                                    </>
                                  ) : (
                                    <div class="flex items-center justify-center">
                                      <StatusBadge status={step.resultStatus || 'Not Run'} />
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Overall Notes (Editable or Read-only Actual Result) */}
                    {canEdit ? (
                      <div class="bg-light-surface dark:bg-dark-surface rounded-lg border border-light-border dark:border-dark-border p-3 sm:p-4">
                        <label class="block text-xs sm:text-sm font-medium text-light-on-surface dark:text-dark-on-surface mb-1.5 sm:mb-2">
                          Overall Notes
                        </label>
                        <textarea
                          x-model="actualResult"
                          x-on:blur="saveStepResults()"
                          class="w-full px-3 py-2 border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface rounded-md text-xs sm:text-sm focus:ring-2 focus:ring-primary focus:border-primary"
                          rows={2}
                          placeholder="Enter overall notes or comments..."
                        >{entry.actualResult || ''}</textarea>
                      </div>
                    ) : entry.actualResult ? (
                      <div class="bg-light-surface dark:bg-dark-surface rounded-lg border border-light-border dark:border-dark-border p-3 sm:p-4">
                        <p class="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted mb-1">
                          Execution Notes / Actual Result
                        </p>
                        <p class="text-[13px] text-light-on-surface dark:text-dark-on-surface font-mono">
                          {entry.actualResult}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

export async function testRunCreatePage(c: Context<{ Bindings: Bindings }>) {
  const user = c.get('user');
  
  if (!user) {
    return c.redirect('/auth/signin');
  }
  
  const db = createDb(c.env.DB);
  
  // Get all test cases
  const allTestCases = await db
    .select({ testCase: testCases })
    .from(testCases)
    .where(readableWhere(testCases.id, testCases.orgId, testCases.visibility, testCases.authorId, user, 'test_case'));
  
  return c.html(
    <Layout user={user} currentPath="/test-run" title="Create Test Suite">
      <div class="p-8 max-w-4xl mx-auto">
        <div class="mb-6">
          <h1 class="text-3xl font-bold text-neutral-900 mb-2">Create Test Suite</h1>
          <p class="text-neutral-600">Select test cases to include in your test run</p>
        </div>
        
        <Card>
          <form
            x-data={`{ 
              selectedIds: [], 
              title: '', 
              description: '',
              visibility: 'public',
              members: [],
              access: {},
              async init() {
                const response = await fetch('/api/org/members');
                if (response.ok) this.members = await response.json();
              },
              isGranted(id) { return !!this.access[String(id)]; },
              toggleMember(id) {
                const key = String(id);
                const next = Object.assign({}, this.access);
                if (next[key]) delete next[key];
                else next[key] = 'read';
                this.access = next;
              },
              setLevel(id, level) { this.access = Object.assign({}, this.access, { [String(id)]: level }); },
              memberGrants() {
                const access = this.access;
                if (this.visibility !== 'private') return [];
                return Object.keys(access).map(function (id) { return { userId: Number(id), permissionLevel: access[id] }; });
              },
              submitting: false,
              async submit() {
                if (this.submitting) return;
                this.submitting = true;
                try {
                  const response = await fetch('/api/test-suites', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      title: this.title,
                      description: this.description || null,
                      visibility: this.visibility,
                      memberAccess: this.memberGrants(),
                      testCaseIds: this.selectedIds
                    })
                  });
                  if (response.ok) {
                    window.location.href = '/test-run';
                  } else {
                    const error = await response.json();
                    alert('Error: ' + (error.error || 'Failed to create test suite'));
                    this.submitting = false;
                  }
                } catch (e) {
                  alert('Error creating test suite');
                  this.submitting = false;
                }
              }
            }`}
            {...{"x-on:submit.prevent": "submit()"}}
            class="space-y-6"
          >
            <div>
              <label class="block text-sm font-medium text-neutral-700 mb-2">
                Suite Title <span class="text-danger-500">*</span>
              </label>
              <input
                type="text"
                name="title"
                x-model="title"
                required
                class="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                placeholder="e.g., Regression Test - Sprint 23"
              />
            </div>
            
            <div>
              <label class="block text-sm font-medium text-neutral-700 mb-2">
                Description
              </label>
              <textarea
                name="description"
                x-model="description"
                rows={2}
                class="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                placeholder="Optional description"
              ></textarea>
            </div>

            <fieldset class="space-y-2">
              <legend class="block text-sm font-medium text-neutral-700 mb-2">Visibility</legend>
              <label class="flex items-center gap-2 text-sm"><input type="radio" name="visibility" value="public" x-model="visibility" /> Public to everyone in your organization</label>
              <label class="flex items-center gap-2 text-sm"><input type="radio" name="visibility" value="private" x-model="visibility" /> Private <span class="inline-flex items-center gap-1 text-neutral-500"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg> only you, admins, and people you select</span></label>
            </fieldset>
            <div class="space-y-2" x-show="visibility === 'private'" x-cloak>
              <p class="text-sm font-medium text-neutral-700">Who else can access this private suite</p>
              <template x-for="member in members" x-bind:key="member.id">
                <div class="flex flex-wrap items-center gap-3 text-sm">
                  <input type="checkbox" x-bind:checked="isGranted(member.id)" x-on:change="toggleMember(member.id)" />
                  <span x-text="(member.fullName || member.email) + ' (' + member.role + ')'"></span>
                  <select class="border border-neutral-300 rounded-lg px-2 py-1" x-show="isGranted(member.id)" x-on:change="setLevel(member.id, $event.target.value)" aria-label="Permission level">
                    <option value="read">Read</option>
                    <option value="write">Write</option>
                    <option value="manage">Manage</option>
                  </select>
                </div>
              </template>
            </div>
            
            <div>
              <label class="block text-sm font-medium text-neutral-700 mb-2">
                Select Test Cases <span class="text-danger-500">*</span>
              </label>
              <p class="text-sm text-neutral-500 mb-3">
                <span x-text="selectedIds.length"></span> test case(s) selected
              </p>
              
              <div class="border border-neutral-200 rounded-lg max-h-96 overflow-y-auto">
                {allTestCases.map(({ testCase }) => (
                  <label
                    key={testCase.id}
                    class="flex items-center gap-3 p-3 hover:bg-neutral-50 border-b border-neutral-100 last:border-b-0 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      x-on:change={`selectedIds.includes(${testCase.id}) ? selectedIds = selectedIds.filter(id => id !== ${testCase.id}) : selectedIds.push(${testCase.id})`}
                      class="w-4 h-4 text-primary-600 border-neutral-300 rounded focus:ring-primary-500"
                    />
                    <div class="flex-1">
                      <span class="text-sm font-mono text-primary-600 mr-2">
                        {generateTestCaseId(testCase.id)}
                      </span>
                      <span class="text-sm font-medium text-neutral-900">{testCase.title}</span>
                    </div>
                    <Badge variant={testCase.priority === 'High' ? 'danger' : testCase.priority === 'Medium' ? 'warning' : 'neutral'}>
                      {testCase.priority || 'Medium'}
                    </Badge>
                  </label>
                ))}
              </div>
            </div>
            
            <div class="flex justify-end gap-3 pt-4 border-t border-neutral-200">
              <Button variant="ghost" href="/test-run">Cancel</Button>
              <button 
                type="submit" 
                class="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                x-bind:disabled="selectedIds.length === 0 || title.trim() === '' || submitting"
              >
                <span x-show="!submitting">Create Test Suite</span>
                <span x-show="submitting">Creating...</span>
              </button>
            </div>
          </form>
        </Card>
      </div>
    </Layout>
  );
}

