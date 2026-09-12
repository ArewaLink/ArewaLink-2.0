import React, { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'accent'
  | 'destructive'
  | 'outline'
  | 'ghost';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      disabled,
      className = '',
      ...props
    },
    ref
  ) => {
    // Base styles
    const baseStyles =
      'inline-flex items-center justify-center font-semibold rounded-lg transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed select-none active:scale-[0.98]';

    // Size variants
    const sizeStyles: Record<ButtonSize, string> = {
      sm: 'h-8 px-3 text-xs gap-1.5',
      md: 'h-10 px-4 text-sm gap-2',
      lg: 'h-12 px-6 text-base gap-2.5',
      icon: 'h-10 w-10 p-0 text-sm',
    };

    // Variant styles
    const variantStyles: Record<ButtonVariant, string> = {
      primary:
        'bg-[#0F5A38] text-white hover:bg-[#167046] active:bg-[#0B4228] focus-visible:ring-[#0F5A38] border border-transparent shadow-sm',
      secondary:
        'bg-[#161E1A] dark:bg-[#1E2823] text-[#D2E8DD] hover:text-white hover:bg-[#23302A] active:bg-[#161E1A] border border-[#24322B] focus-visible:ring-[#419E70]',
      tertiary:
        'bg-transparent text-[#9AAFA5] hover:text-white hover:bg-[#161E1A] dark:hover:bg-[#161E1A]/60 border border-transparent focus-visible:ring-[#419E70]',
      accent:
        'bg-[#D4AF37] text-[#141D18] hover:bg-[#E5C158] active:bg-[#B89628] focus-visible:ring-[#D4AF37] font-bold shadow-sm',
      destructive:
        'bg-[#EF4444] text-white hover:bg-[#DC2626] active:bg-[#B91C1C] focus-visible:ring-[#EF4444] shadow-sm',
      outline:
        'bg-transparent text-current hover:bg-[#0F5A38]/10 border border-[#24322B] dark:border-[#24322B] focus-visible:ring-[#0F5A38]',
      ghost:
        'bg-transparent text-current hover:bg-[#0F5A38]/10 active:bg-[#0F5A38]/20 border border-transparent',
    };

    const widthStyle = fullWidth ? 'w-full' : '';

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${widthStyle} ${className}`}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          leftIcon && <span className="shrink-0">{leftIcon}</span>
        )}
        {children && <span className="truncate">{children}</span>}
        {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = 'Button';
