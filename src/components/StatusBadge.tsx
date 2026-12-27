import type { FC } from 'hono/jsx';
import { Badge } from './Badge';

interface StatusBadgeProps {
  status: string;
  type?: 'case' | 'run';
}

const statusVariants: Record<string, 'success' | 'danger' | 'warning' | 'neutral' | 'info' | 'primary' | 'retest'> = {
  'Passed': 'success',
  'Failed': 'danger',
  'Blocked': 'warning',
  'Retest': 'retest',
  'Not Run': 'neutral',
  'In Progress': 'info',
  'Hold': 'warning',
  'Invalid': 'neutral',
  'Draft': 'neutral',
  'Ready': 'info',
  'Approved': 'success',
  'Under Review': 'retest',
  'In Review': 'retest',
  'Baselined': 'success',
  'Outdated': 'warning',
  'Completed': 'success',
  'Open': 'info',
};

export const StatusBadge: FC<StatusBadgeProps> = ({ status }) => {
  const variant = statusVariants[status] || 'neutral';
  return <Badge variant={variant}>{status}</Badge>;
};
