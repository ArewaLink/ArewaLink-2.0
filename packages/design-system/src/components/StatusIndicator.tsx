import React from 'react';
import { Check, CheckCheck, Clock, AlertCircle } from 'lucide-react';

export type UserPresenceStatus = 'online' | 'offline' | 'away' | 'busy' | 'typing';
export type MessageDeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface PresenceBadgeProps {
  status: UserPresenceStatus;
  showLabel?: boolean;
  className?: string;
}

export const PresenceIndicator: React.FC<PresenceBadgeProps> = ({
  status,
  showLabel = false,
  className = '',
}) => {
  const presenceMap: Record<
    UserPresenceStatus,
    { label: string; dotClass: string; bgClass: string; textClass: string }
  > = {
    online: {
      label: 'Online',
      dotClass: 'bg-[#10B981]',
      bgClass: 'bg-[#10B981]/15 border-[#10B981]/30',
      textClass: 'text-[#10B981]',
    },
    offline: {
      label: 'Offline',
      dotClass: 'bg-[#677E73]',
      bgClass: 'bg-[#677E73]/15 border-[#677E73]/30',
      textClass: 'text-[#9AAFA5]',
    },
    away: {
      label: 'Away',
      dotClass: 'bg-[#F59E0B]',
      bgClass: 'bg-[#F59E0B]/15 border-[#F59E0B]/30',
      textClass: 'text-[#F59E0B]',
    },
    busy: {
      label: 'Busy / In Call',
      dotClass: 'bg-[#EF4444]',
      bgClass: 'bg-[#EF4444]/15 border-[#EF4444]/30',
      textClass: 'text-[#EF4444]',
    },
    typing: {
      label: 'Typing...',
      dotClass: 'bg-[#D4AF37]',
      bgClass: 'bg-[#D4AF37]/15 border-[#D4AF37]/30',
      textClass: 'text-[#D4AF37]',
    },
  };

  const conf = presenceMap[status] || presenceMap.offline;

  if (!showLabel) {
    if (status === 'typing') {
      return (
        <span className={`inline-flex items-center gap-0.5 ${className}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:-0.3s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:-0.15s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce" />
        </span>
      );
    }
    return <span className={`inline-block w-2.5 h-2.5 rounded-full ${conf.dotClass} ${className}`} />;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border ${conf.bgClass} ${conf.textClass} ${className}`}
    >
      {status === 'typing' ? (
        <span className="flex items-center gap-0.5 mr-0.5">
          <span className="w-1 h-1 rounded-full bg-current animate-bounce [animation-delay:-0.3s]" />
          <span className="w-1 h-1 rounded-full bg-current animate-bounce [animation-delay:-0.15s]" />
          <span className="w-1 h-1 rounded-full bg-current animate-bounce" />
        </span>
      ) : (
        <span className={`w-1.5 h-1.5 rounded-full ${conf.dotClass}`} />
      )}
      <span>{conf.label}</span>
    </span>
  );
};

export interface DeliveryStatusProps {
  status: MessageDeliveryStatus;
  className?: string;
  size?: number;
}

export const DeliveryStatus: React.FC<DeliveryStatusProps> = ({
  status,
  className = '',
  size = 14,
}) => {
  switch (status) {
    case 'sending':
      return <Clock size={size} className={`text-[#677E73] animate-spin ${className}`} aria-label="Sending" />;
    case 'sent':
      return <Check size={size} className={`text-[#9AAFA5] ${className}`} aria-label="Sent" />;
    case 'delivered':
      return <CheckCheck size={size} className={`text-[#9AAFA5] ${className}`} aria-label="Delivered" />;
    case 'read':
      return <CheckCheck size={size} className={`text-[#10B981] ${className}`} aria-label="Read" />;
    case 'failed':
      return <AlertCircle size={size} className={`text-[#EF4444] ${className}`} aria-label="Delivery Failed" />;
    default:
      return null;
  }
};
