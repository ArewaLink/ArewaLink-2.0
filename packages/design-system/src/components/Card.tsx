import React, { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'outline' | 'interactive';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  children: ReactNode;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'default',
  padding = 'md',
  className = '',
  ...props
}) => {
  const variantStyles = {
    default: 'bg-[#161E1A] dark:bg-[#161E1A] border border-[#24322B] shadow-sm',
    elevated: 'bg-[#161E1A] dark:bg-[#161E1A] border border-[#24322B] shadow-lg',
    outline: 'bg-transparent border border-[#24322B]',
    interactive:
      'bg-[#161E1A] dark:bg-[#161E1A] border border-[#24322B] hover:border-[#419E70]/60 hover:bg-[#1C2722] transition-all duration-150 cursor-pointer shadow-sm',
  };

  const paddingStyles = {
    none: 'p-0',
    sm: 'p-3',
    md: 'p-5',
    lg: 'p-6',
  };

  return (
    <div
      className={`rounded-xl ${variantStyles[variant]} ${paddingStyles[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardHeader: React.FC<{
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}> = ({ title, subtitle, action, className = '' }) => (
  <div className={`flex items-start justify-between gap-3 border-b border-[#24322B] pb-3 mb-4 ${className}`}>
    <div>
      <h3 className="text-sm font-bold text-white leading-snug">{title}</h3>
      {subtitle && <p className="text-xs text-[#9AAFA5] mt-0.5">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const CardContent: React.FC<{ children: ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <div className={`space-y-3 ${className}`}>{children}</div>;

export const CardFooter: React.FC<{ children: ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`flex items-center justify-between border-t border-[#24322B] pt-3 mt-4 text-xs ${className}`}>
    {children}
  </div>
);
