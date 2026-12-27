import type { FC } from 'hono/jsx';

interface ButtonProps {
  children: any;
  type?: 'button' | 'submit';
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  className?: string;
  href?: string;
  icon?: string;
  onClick?: string;
}

const variantStyles = {
  primary: 'bg-primary hover:bg-primary-hover text-white border border-transparent',
  secondary: 'bg-light-surface dark:bg-dark-surface hover:bg-light-surface-subtle dark:hover:bg-dark-surface-subtle text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border',
  ghost: 'bg-transparent hover:bg-light-surface-subtle dark:hover:bg-dark-surface-subtle text-light-on-surface-secondary dark:text-dark-on-surface-secondary border border-transparent',
  danger: 'bg-failed hover:bg-danger-700 text-white border border-transparent',
};

const sizeStyles = {
  sm: 'h-8 px-2.5 text-[12px]',
  md: 'h-9 px-3.5 text-[13px]',
  lg: 'h-11 px-5 text-[14px]',
};

export const Button: FC<ButtonProps> = ({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  disabled = false,
  className = '',
  href,
  icon,
  onClick,
}) => {
  const baseClass = 'inline-flex items-center justify-center gap-1.5 font-medium rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-primary/50';
  const classes = `${baseClass} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`;

  if (href) {
    return (
      <a href={href} class={classes}>
        {icon && <span dangerouslySetInnerHTML={{ __html: icon }} />}
        {children}
      </a>
    );
  }

  return (
    <button
      type={type}
      class={classes}
      disabled={disabled}
      onclick={onClick}
    >
      {icon && <span dangerouslySetInnerHTML={{ __html: icon }} />}
      {children}
    </button>
  );
};
