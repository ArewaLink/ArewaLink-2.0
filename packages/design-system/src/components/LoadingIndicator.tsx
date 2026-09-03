import React from 'react';
import { Loader2 } from 'lucide-react';

export interface LoadingIndicatorProps {
  variant?: 'spinner' | 'dots' | 'pulse';
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
}

export const LoadingIndicator: React.FC<LoadingIndicatorProps> = ({
  variant = 'spinner',
  size = 'md',
  label,
  className = '',
}) => {
  const sizeMap = {
    sm: { icon: 'w-4 h-4', dot: 'w-1.5 h-1.5', text: 'text-xs' },
    md: { icon: 'w-6 h-6', dot: 'w-2 h-2', text: 'text-sm' },
    lg: { icon: 'w-8 h-8', dot: 'w-3 h-3', text: 'text-base' },
  };

  const conf = sizeMap[size];

  return (
    <div className={`flex flex-col items-center justify-center gap-2 select-none ${className}`}>
      {variant === 'spinner' && (
        <Loader2 className={`${conf.icon} animate-spin text-[#0F5A38] dark:text-[#419E70]`} />
      )}

      {variant === 'dots' && (
        <div className="flex items-center gap-1.5">
          <span className={`${conf.dot} rounded-full bg-[#0F5A38] animate-bounce [animation-delay:-0.3s]`} />
          <span className={`${conf.dot} rounded-full bg-[#0F5A38] animate-bounce [animation-delay:-0.15s]`} />
          <span className={`${conf.dot} rounded-full bg-[#0F5A38] animate-bounce`} />
        </div>
      )}

      {variant === 'pulse' && (
        <div className={`${conf.icon} rounded-full bg-[#0F5A38]/30 animate-ping`} />
      )}

      {label && <span className={`${conf.text} font-medium text-[#9AAFA5]`}>{label}</span>}
    </div>
  );
};
