import React, { ReactNode } from 'react';

export interface DividerProps {
  orientation?: 'horizontal' | 'vertical';
  label?: ReactNode;
  className?: string;
}

export const Divider: React.FC<DividerProps> = ({
  orientation = 'horizontal',
  label,
  className = '',
}) => {
  if (orientation === 'vertical') {
    return <div className={`inline-block w-px self-stretch bg-[#24322B] min-h-[1rem] ${className}`} />;
  }

  if (label) {
    return (
      <div className={`flex items-center my-4 ${className}`}>
        <div className="flex-grow border-t border-[#24322B]" />
        <span className="px-3 text-xs font-semibold text-[#677E73] select-none uppercase tracking-wider">
          {label}
        </span>
        <div className="flex-grow border-t border-[#24322B]" />
      </div>
    );
  }

  return <hr className={`border-t border-[#24322B] my-3 ${className}`} />;
};
