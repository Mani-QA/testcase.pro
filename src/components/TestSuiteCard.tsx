import type { FC } from 'hono/jsx';
import { StatusBadge } from './StatusBadge';
import { formatDate } from '../lib/utils';

interface TestSuiteCardProps {
  suite: {
    id: number;
    title: string;
    description: string | null;
    status: string | null;
    visibility?: string | null;
    createdAt: string | null;
    creator?: { fullName: string | null; email: string } | null;
    stats: {
      total: number;
      passed: number;
      failed: number;
      blocked: number;
      notRun: number;
    };
  };
  canEdit: boolean;
}

export const TestSuiteCard: FC<TestSuiteCardProps> = ({ suite, canEdit }) => {
  const { stats } = suite;
  const executed = stats.passed + stats.failed + stats.blocked;
  const progressPct = stats.total > 0 ? Math.round((executed / stats.total) * 100) : 0;

  return (
    <a
      href={`/test-run/${suite.id}`}
      class="block bg-light-surface dark:bg-dark-surface rounded-lg border border-light-border dark:border-dark-border hover:border-primary/50 transition-colors cursor-pointer group"
    >
      <div class="p-4">
        {/* Row 1: Title + Status + Delete */}
        <div class="flex items-start sm:items-center justify-between gap-2 mb-1.5">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <h3 class="text-[15px] font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface group-hover:text-primary transition-colors truncate">
              {suite.title}
            </h3>
            {suite.visibility === 'private' && (
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-untested-bg text-on-untested-bg dark:bg-dark-surface-subtle dark:text-dark-on-surface-secondary" title="Private">
                <span class="material-symbols-outlined text-[13px]" aria-hidden="true">lock</span>
                Private
              </span>
            )}
            <StatusBadge status={suite.status || 'In Progress'} />
          </div>
          {canEdit && (
            <button
              type="button"
              class="p-1.5 text-light-on-surface-muted hover:text-failed hover:bg-failed-bg rounded-md transition-colors sm:opacity-0 sm:group-hover:opacity-100 flex-shrink-0"
              title="Delete suite"
              onclick={`event.preventDefault(); event.stopPropagation(); if(confirm('Delete this test suite?')) { htmx.ajax('DELETE', '/api/test-suites/${suite.id}', {target: '#test-suites-list', swap: 'innerHTML'}); }`}
            >
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
            </button>
          )}
        </div>

        {/* Row 2: Description */}
        {suite.description && (
          <p class="hidden sm:block text-[13px] text-light-on-surface-secondary dark:text-dark-on-surface-secondary mb-3 line-clamp-2">
            {suite.description}
          </p>
        )}

        {/* Row 3: Progress bar + mono metrics */}
        <div class="bg-light-background dark:bg-dark-background border border-light-border/70 dark:border-dark-border rounded-md p-3 mb-3">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[11px] font-medium uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Execution Progress
            </span>
            <span class="font-mono text-[12px] font-semibold tabular-nums text-primary">
              {progressPct}%
            </span>
          </div>
          <div class="h-2 bg-light-surface-subtle dark:bg-dark-surface-subtle rounded-full overflow-hidden flex mb-2.5">
            {stats.passed > 0 && (
              <div class="bg-passed h-full" style={`width: ${(stats.passed / stats.total) * 100}%`} />
            )}
            {stats.failed > 0 && (
              <div class="bg-failed h-full" style={`width: ${(stats.failed / stats.total) * 100}%`} />
            )}
            {stats.blocked > 0 && (
              <div class="bg-blocked h-full" style={`width: ${(stats.blocked / stats.total) * 100}%`} />
            )}
          </div>
          <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-4 gap-y-1 text-[12px] font-mono tabular-nums text-light-on-surface-secondary dark:text-dark-on-surface-secondary">
            <span class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-passed"></span>
              <span>{stats.passed} passed</span>
            </span>
            <span class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-failed"></span>
              <span>{stats.failed} failed</span>
            </span>
            <span class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-blocked"></span>
              <span>{stats.blocked} blocked</span>
            </span>
            <span class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-untested/50"></span>
              <span>{stats.notRun} untested</span>
            </span>
          </div>
        </div>

        {/* Row 4: Footer */}
        <div class="flex items-center justify-between text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted pt-2 border-t border-light-border/70 dark:border-dark-border">
          <span>{formatDate(suite.createdAt)}</span>
          {suite.creator && (
            <span class="hidden sm:inline-flex items-center gap-1">
              <span class="material-symbols-outlined text-[14px]" aria-hidden="true">person</span>
              {suite.creator.fullName || suite.creator.email}
            </span>
          )}
        </div>
      </div>
    </a>
  );
};
