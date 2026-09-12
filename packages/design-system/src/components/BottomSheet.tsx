import React, { useEffect, useId, useRef, ReactNode } from 'react';
import { X } from 'lucide-react';

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  onClose,
  title,
  children,
  className = '',
}) => {
  const sheetId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (!isOpen) return;
    returnFocusRef.current = document.activeElement as HTMLElement;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    window.setTimeout(() => sheetRef.current?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')?.focus(), 0);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
      returnFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs">
      {/* Backdrop Click */}
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      {/* Sheet Body */}
      <div
        role="dialog"
        aria-modal="true"
        ref={sheetRef}
        aria-labelledby={title ? `${sheetId}-title` : undefined}
        className={`relative z-10 w-full max-w-lg bg-[#161E1A] border-t border-[#24322B] rounded-t-2xl shadow-2xl p-5 flex flex-col max-h-[85vh] animate-slideUp ${className}`}
      >
        {/* Drag Handle Bar */}
        <div className="w-12 h-1.5 bg-[#24322B] rounded-full mx-auto mb-4 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#24322B] mb-3">
          {title && <h3 id={`${sheetId}-title`} className="text-sm font-bold text-white">{title}</h3>}
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#9AAFA5] hover:text-white"
            aria-label="Close sheet"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};
