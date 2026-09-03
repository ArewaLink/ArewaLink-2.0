import React, { ReactNode } from 'react';
import {
  Inbox,
  AlertCircle,
  WifiOff,
  ShieldAlert,
  HelpCircle,
  RefreshCw,
} from 'lucide-react';
import { Button } from './Button.tsx';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center p-8 text-center rounded-2xl bg-[#161E1A]/60 border border-[#24322B] max-w-md mx-auto ${className}`}
    >
      <div className="w-12 h-12 rounded-full bg-[#0F5A38]/20 border border-[#0F5A38]/40 flex items-center justify-center text-[#419E70] mb-4">
        {icon || <Inbox className="w-6 h-6" />}
      </div>
      <h3 className="text-sm font-bold text-white mb-1">{title}</h3>
      <p className="text-xs text-[#9AAFA5] leading-relaxed mb-4">{description}</p>
      {action && (
        <Button variant="primary" size="sm" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
};

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Something Went Wrong',
  message,
  onRetry,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center p-8 text-center rounded-2xl bg-[#161E1A] border border-[#EF4444]/40 max-w-md mx-auto ${className}`}
    >
      <div className="w-12 h-12 rounded-full bg-[#EF4444]/20 border border-[#EF4444]/40 flex items-center justify-center text-[#EF4444] mb-4">
        <AlertCircle className="w-6 h-6" />
      </div>
      <h3 className="text-sm font-bold text-white mb-1">{title}</h3>
      <p className="text-xs text-[#9AAFA5] leading-relaxed mb-4">{message}</p>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Try Again
        </Button>
      )}
    </div>
  );
};

export interface OfflineBannerProps {
  isOffline: boolean;
  onReconnect?: () => void;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({ isOffline, onReconnect }) => {
  if (!isOffline) return null;

  return (
    <div className="bg-[#EF4444] text-white px-4 py-2 text-xs font-semibold flex items-center justify-between shadow-md">
      <div className="flex items-center gap-2">
        <WifiOff className="w-4 h-4 animate-pulse" />
        <span>You are currently offline. Messages will queue and sync when reconnected.</span>
      </div>
      {onReconnect && (
        <button
          onClick={onReconnect}
          className="underline hover:text-white/80 text-[11px] font-mono font-bold ml-2 cursor-pointer"
        >
          Reconnect
        </button>
      )}
    </div>
  );
};

export interface PermissionDeniedProps {
  permissionName: string;
  reason: string;
  onRequest?: () => void;
}

export const PermissionDeniedState: React.FC<PermissionDeniedProps> = ({
  permissionName,
  reason,
  onRequest,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center rounded-2xl bg-[#161E1A] border border-[#F59E0B]/40 max-w-md mx-auto">
      <div className="w-12 h-12 rounded-full bg-[#F59E0B]/20 border border-[#F59E0B]/40 flex items-center justify-center text-[#F59E0B] mb-4">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <h3 className="text-sm font-bold text-white mb-1">
        {permissionName} Permission Required
      </h3>
      <p className="text-xs text-[#9AAFA5] leading-relaxed mb-4">{reason}</p>
      {onRequest && (
        <Button variant="accent" size="sm" onClick={onRequest}>
          Grant Permission
        </Button>
      )}
    </div>
  );
};

export const UnavailableState: React.FC<{ featureName: string }> = ({ featureName }) => (
  <div className="flex flex-col items-center justify-center p-8 text-center rounded-2xl bg-[#161E1A]/40 border border-[#24322B] max-w-md mx-auto">
    <div className="w-12 h-12 rounded-full bg-[#161E1A] border border-[#24322B] flex items-center justify-center text-[#9AAFA5] mb-4">
      <HelpCircle className="w-6 h-6" />
    </div>
    <h3 className="text-sm font-bold text-white mb-1">{featureName} Unavailable</h3>
    <p className="text-xs text-[#9AAFA5] leading-relaxed">
      This module is slated for subsequent construction phases per master roadmap.
    </p>
  </div>
);
