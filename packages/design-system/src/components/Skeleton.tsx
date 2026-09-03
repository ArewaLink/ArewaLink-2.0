import React from 'react';

export interface SkeletonProps {
  variant?: 'text' | 'circular' | 'rectangular' | 'rounded';
  width?: string | number;
  height?: string | number;
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  variant = 'text',
  width,
  height,
  className = '',
}) => {
  const variantClasses = {
    text: 'rounded h-4 w-full',
    circular: 'rounded-full',
    rectangular: 'rounded-none',
    rounded: 'rounded-xl',
  };

  const style: React.CSSProperties = {
    width: width !== undefined ? width : undefined,
    height: height !== undefined ? height : undefined,
  };

  return (
    <div
      style={style}
      className={`animate-pulse bg-[#161E1A] dark:bg-[#1E2823] border border-[#24322B]/50 ${variantClasses[variant]} ${className}`}
      aria-hidden="true"
    />
  );
};

export const SkeletonCard: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`p-4 rounded-xl bg-[#161E1A] border border-[#24322B] space-y-3 ${className}`}>
    <div className="flex items-center space-x-3">
      <Skeleton variant="circular" width={40} height={40} />
      <div className="space-y-1.5 flex-1">
        <Skeleton variant="text" width="60%" height={14} />
        <Skeleton variant="text" width="40%" height={12} />
      </div>
    </div>
    <Skeleton variant="rounded" height={60} />
    <div className="flex justify-between items-center pt-2">
      <Skeleton variant="text" width="30%" height={12} />
      <Skeleton variant="text" width="20%" height={12} />
    </div>
  </div>
);

export const SkeletonListItem: React.FC<{ count?: number }> = ({ count = 1 }) => (
  <div className="space-y-2">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="flex items-center space-x-3 p-3 rounded-lg bg-[#161E1A]/60 border border-[#24322B]/40"
      >
        <Skeleton variant="circular" width={36} height={36} />
        <div className="flex-1 space-y-1.5">
          <Skeleton variant="text" width="50%" height={14} />
          <Skeleton variant="text" width="75%" height={12} />
        </div>
        <Skeleton variant="text" width={40} height={10} />
      </div>
    ))}
  </div>
);
