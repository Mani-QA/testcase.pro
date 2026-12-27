import type { FC } from 'hono/jsx';

interface BadgeProps {
  children: any;
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'info' | 'retest';
  size?: 'sm' | 'md';
}

const variantStyles = {
  primary: 'bg-primary-tint text-primary dark:bg-blue-950/60 dark:text-blue-300',
  success: 'bg-passed-bg text-on-passed-bg dark:bg-emerald-950/60 dark:text-emerald-300',
  warning: 'bg-blocked-bg text-on-blocked-bg dark:bg-amber-950/60 dark:text-amber-300',
  danger: 'bg-failed-bg text-on-failed-bg dark:bg-red-950/60 dark:text-red-300',
  retest: 'bg-retest-bg text-on-retest-bg dark:bg-violet-950/60 dark:text-violet-300',
  neutral: 'bg-untested-bg text-on-untested-bg dark:bg-dark-surface-subtle dark:text-dark-on-surface-secondary',
  info: 'bg-primary-tint text-primary dark:bg-blue-950/60 dark:text-blue-300',
};

const sizeStyles = {
  sm: 'px-2 py-0.5 text-[11px]',
  md: 'px-2.5 py-0.5 text-[11px]',
};

export const Badge: FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'md',
}) => {
  return (
    <span class={`inline-flex items-center font-medium rounded-full whitespace-nowrap ${variantStyles[variant]} ${sizeStyles[size]}`}>
      {children}
    </span>
  );
};
