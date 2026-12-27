import type { FC } from 'hono/jsx';
import { Card } from './Card';
import { Badge } from './Badge';
import { StatusBadge } from './StatusBadge';
import { Button } from './Button';
import { generateTestCaseId, formatDate, PRIORITY_COLORS } from '../lib/utils';

interface TestCaseCardProps {
  testCase: {
    id: number;
    title: string;
    description: string | null;
    priority: string | null;
    status: string | null;
    isAutomated: boolean;
    visibility?: string | null;
    createdAt: string | null;
    steps?: any[];
    tags?: any[];
    author?: { fullName: string | null; email: string } | null;
  };
  canEdit: boolean;
  selectMode?: boolean;
  isSelected?: boolean;
}

const icons = {
  edit: `<span class="material-symbols-outlined text-[16px]" aria-hidden="true">edit</span>`,
  delete: `<span class="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>`,
};

export const TestCaseCard: FC<TestCaseCardProps> = ({
  testCase,
  canEdit,
  selectMode = false,
  isSelected = false,
}) => {
  const priorityVariant = (PRIORITY_COLORS[testCase.priority || 'Medium'] as any) || 'neutral';

  return (
    <Card padding={false} className="hover:border-primary/40 transition-colors">
      <div class="p-4">
        {/* Header row: Monospace ID + actions */}
        <div class="flex items-start sm:items-center justify-between gap-2 mb-1.5">
          <div class="flex items-center gap-2">
            {selectMode && canEdit && (
              <button
                type="button"
                class="p-0.5 hover:bg-light-surface-subtle rounded transition-colors"
                hx-post={isSelected ? `/api/test-cases/${testCase.id}/deselect` : `/api/test-cases/${testCase.id}/select`}
                hx-target="closest .card"
                hx-swap="outerHTML"
              >
                <span class={`material-symbols-outlined text-[20px] ${isSelected ? 'text-primary' : 'text-light-on-surface-muted'}`} aria-hidden="true">
                  {isSelected ? 'check_box' : 'check_box_outline_blank'}
                </span>
              </button>
            )}
            <span class="font-mono text-[12px] font-semibold text-primary bg-primary-tint dark:bg-blue-950/60 dark:text-blue-300 px-2 py-0.5 rounded tabular-nums">
              {generateTestCaseId(testCase.id)}
            </span>
            {testCase.visibility === 'private' && (
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-untested-bg text-on-untested-bg dark:bg-dark-surface-subtle dark:text-dark-on-surface-secondary" title="Private">
                <span class="material-symbols-outlined text-[13px]" aria-hidden="true">lock</span>
                Private
              </span>
            )}
          </div>

          {!selectMode && canEdit && (
            <div class="flex gap-1 flex-shrink-0">
              <div class="hidden sm:flex gap-1">
                <Button variant="ghost" size="sm" icon={icons.edit} href={`/test-case/${testCase.id}/edit`}>
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={icons.delete}
                  onClick={`if(confirm('Are you sure you want to delete this test case?')) { htmx.ajax('DELETE', '/api/test-cases/${testCase.id}', {target: '#test-cases-list', swap: 'innerHTML'}); }`}
                >
                  Delete
                </Button>
              </div>
              <div class="flex sm:hidden gap-1">
                <a
                  href={`/test-case/${testCase.id}/edit`}
                  class="p-1.5 text-light-on-surface-muted hover:text-primary hover:bg-light-surface-subtle rounded-md transition-colors"
                >
                  <span dangerouslySetInnerHTML={{ __html: icons.edit }} />
                </a>
                <button
                  type="button"
                  class="p-1.5 text-light-on-surface-muted hover:text-failed hover:bg-failed-bg rounded-md transition-colors"
                  onclick={`if(confirm('Are you sure you want to delete this test case?')) { htmx.ajax('DELETE', '/api/test-cases/${testCase.id}', {target: '#test-cases-list', swap: 'innerHTML'}); }`}
                >
                  <span dangerouslySetInnerHTML={{ __html: icons.delete }} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Title */}
        <h3 class="text-[15px] font-semibold tracking-tight mb-1">
          <a
            href={`/test-case/${testCase.id}`}
            class="text-light-on-surface dark:text-dark-on-surface hover:text-primary transition-colors"
          >
            {testCase.title}
          </a>
        </h3>

        {/* Description */}
        {testCase.description && (
          <p class="text-[13px] text-light-on-surface-secondary dark:text-dark-on-surface-secondary mb-3 line-clamp-2">
            {testCase.description}
          </p>
        )}

        {/* Badges */}
        <div class="flex flex-wrap items-center gap-1.5">
          <Badge variant={priorityVariant}>{testCase.priority || 'Medium'}</Badge>
          <StatusBadge status={testCase.status || 'Draft'} type="case" />
          {testCase.isAutomated && <Badge variant="retest">Automated</Badge>}
          {testCase.tags?.slice(0, 3).map((tag: any) => (
            <Badge key={tag.id} variant="neutral">{tag.name}</Badge>
          ))}
          {testCase.tags && testCase.tags.length > 3 && (
            <span class="text-[11px] font-mono text-light-on-surface-muted">+{testCase.tags.length - 3}</span>
          )}
        </div>

        {/* Footer metadata */}
        <div class="flex items-center justify-between text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted pt-2.5 border-t border-light-border/70 dark:border-dark-border mt-3">
          <span>
            {formatDate(testCase.createdAt)}
            {testCase.author ? ` · ${testCase.author.fullName || testCase.author.email}` : ''}
          </span>
          {testCase.steps && testCase.steps.length > 0 && (
            <span class="font-mono tabular-nums">{testCase.steps.length} steps</span>
          )}
        </div>
      </div>
    </Card>
  );
};
