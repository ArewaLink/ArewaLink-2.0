import React, { ReactNode } from 'react';

export type BadgeVariant =
  | 'primary'
  | 'accent'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'neutral';

export interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  pill?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'md',
  pill = false,
  className = '',
}) => {
  const variantStyles: Record<BadgeVariant, string> = {
    primary: 'bg-[#0F5A38]/20 text-[#419E70] border border-[#0F5A38]/50',
    accent: 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/50',
    success: 'bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/40',
    warning: 'bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/40',
    error: 'bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/40',
    info: 'bg-[#3B82F6]/20 text-[#60A5FA] border border-[#3B82F6]/40',
    neutral: 'bg-[#161E1A] text-[#9AAFA5] border border-[#24322B]',
  };

  const sizeStyles = {
    sm: 'px-1.5 py-0.5 text-[10px] font-mono',
    md: 'px-2 py-0.5 text-xs font-semibold',
  };

  const radius = pill ? 'rounded-full' : 'rounded';

  return (
    <span
      className={`inline-flex items-center justify-center font-medium ${sizeStyles[size]} ${variantStyles[variant]} ${radius} ${className}`}
    >
      {children}
    </span>
  );
};

export interface ChipProps {
  label: string;
  selected?: boolean;
  onClick?: () => void;
  onDelete?: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export const Chip: React.FC<ChipProps> = ({
  label,
  selected = false,
  onClick,
  onDelete,
  icon,
  disabled = false,
  className = '',
}) => {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all border select-none ${
        selected
          ? 'bg-[#0F5A38] text-white border-[#419E70] shadow-sm'
          : 'bg-[#161E1A] text-[#9AAFA5] border-[#24322B] hover:text-white hover:border-[#419E70]/50'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${className}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{label}</span>
      {onDelete && (
        <span
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="ml-1 hover:text-white rounded-full p-0.5"
          role="button"
          tabIndex={0}
          aria-label={`Remove ${label}`}
        >
          ×
        </span>
      )}
    </button>
  );
};
