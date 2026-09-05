import React, { ReactNode } from 'react';

export interface ListItemProps {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  selected?: boolean;
  unread?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

export const ListItem: React.FC<ListItemProps> = ({
  leading,
  title,
  subtitle,
  trailing,
  selected = false,
  unread = false,
  disabled = false,
  onClick,
  className = '',
}) => {
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick && !disabled ? 0 : undefined}
      onClick={disabled ? undefined : onClick}
      onKeyDown={(e) => {
        if (onClick && !disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      className={`flex items-center justify-between gap-3 p-3 rounded-lg transition-all select-none ${
        selected
          ? 'bg-[#0F5A38]/20 border border-[#0F5A38]/50 text-white'
          : 'hover:bg-[#161E1A] text-[#F0F4F2] border border-transparent'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      {/* Leading */}
      {leading && <div className="shrink-0">{leading}</div>}

      {/* Center Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div
            className={`text-sm truncate ${
              unread ? 'font-bold text-white' : 'font-medium text-[#F0F4F2]'
            }`}
          >
            {title}
          </div>
        </div>
        {subtitle && (
          <div
            className={`text-xs truncate mt-0.5 ${
              unread ? 'text-[#D2E8DD] font-medium' : 'text-[#9AAFA5]'
            }`}
          >
            {subtitle}
          </div>
        )}
      </div>

      {/* Trailing */}
      {trailing && <div className="shrink-0 flex items-center gap-2">{trailing}</div>}
    </div>
  );
};
