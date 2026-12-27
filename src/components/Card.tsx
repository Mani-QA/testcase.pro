import type { FC } from 'hono/jsx';

interface CardProps {
  children: any;
  title?: string;
  subtitle?: string;
  className?: string;
  padding?: boolean;
}

export const Card: FC<CardProps> = ({
  children,
  title,
  subtitle,
  className = '',
  padding = true,
}) => {
  return (
    <div
      class={`bg-light-surface dark:bg-dark-surface rounded-lg border border-light-border dark:border-dark-border ${className}`}
    >
      {(title || subtitle) && (
        <div class="px-4 sm:px-5 py-3.5 border-b border-light-border dark:border-dark-border">
          {title && (
            <h3 class="text-[15px] font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              {title}
            </h3>
          )}
          {subtitle && (
            <p class="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      )}
      <div class={padding ? 'p-4 sm:p-5' : ''}>{children}</div>
    </div>
  );
};
