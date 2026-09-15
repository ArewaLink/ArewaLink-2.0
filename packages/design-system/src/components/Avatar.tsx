import React from 'react';
import { User, Users } from 'lucide-react';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
export type AvatarStatus = 'online' | 'offline' | 'away' | 'busy' | 'typing';

export interface AvatarProps {
  src?: string;
  name?: string;
  size?: AvatarSize;
  status?: AvatarStatus;
  isGroup?: boolean;
  alt?: string;
  className?: string;
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  status,
  isGroup = false,
  alt = name || 'Avatar',
  className = '',
}) => {
  const sizeMap: Record<AvatarSize, { dimension: string; text: string; dot: string; icon: string }> = {
    xs: { dimension: 'w-6 h-6', text: 'text-[10px]', dot: 'w-2 h-2 border', icon: 'w-3 h-3' },
    sm: { dimension: 'w-8 h-8', text: 'text-xs', dot: 'w-2.5 h-2.5 border-[1.5px]', icon: 'w-4 h-4' },
    md: { dimension: 'w-10 h-10', text: 'text-sm', dot: 'w-3 h-3 border-2', icon: 'w-5 h-5' },
    lg: { dimension: 'w-12 h-12', text: 'text-base', dot: 'w-3.5 h-3.5 border-2', icon: 'w-6 h-6' },
    xl: { dimension: 'w-16 h-16', text: 'text-xl', dot: 'w-4 h-4 border-2', icon: 'w-8 h-8' },
    '2xl': { dimension: 'w-20 h-20', text: 'text-2xl', dot: 'w-5 h-5 border-2', icon: 'w-10 h-10' },
  };

  const statusColorMap: Record<AvatarStatus, string> = {
    online: 'bg-[#10B981]',
    offline: 'bg-[#677E73]',
    away: 'bg-[#F59E0B]',
    busy: 'bg-[#EF4444]',
    typing: 'bg-[#D4AF37]',
  };

  const getInitials = (str?: string): string => {
    if (!str) return '';
    const parts = str.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const config = sizeMap[size];
  const initials = getInitials(name);

  return (
    <div className={`relative inline-flex shrink-0 select-none ${className}`}>
      <div
        className={`${config.dimension} rounded-full overflow-hidden flex items-center justify-center font-bold bg-[#0F5A38]/30 border border-[#0F5A38]/50 text-[#D2E8DD]`}
      >
        {src ? (
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            onError={(e) => {
              // Hide broken image to fallback to initials/icon
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
        ) : initials ? (
          <span className={config.text}>{initials}</span>
        ) : isGroup ? (
          <Users className={config.icon} />
        ) : (
          <User className={config.icon} />
        )}
      </div>

      {/* Status Dot */}
      {status && (
        <span
          className={`absolute bottom-0 right-0 rounded-full border-[#0F1411] ${config.dot} ${statusColorMap[status]}`}
          aria-label={`Status: ${status}`}
        />
      )}
    </div>
  );
};
