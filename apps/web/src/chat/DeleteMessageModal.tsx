import React, { useState } from 'react';
import { Trash2, AlertTriangle, X, Loader2 } from 'lucide-react';
import { Button } from '../../../../packages/design-system/src/index.ts';
import { Message } from '../../../../packages/shared-types/src/index.ts';

interface DeleteMessageModalProps {
  isOpen: boolean;
  onClose: () => void;
  message: Message | null;
  canDeleteForEveryone: boolean;
  onDelete: (deleteFor: 'self' | 'everyone') => Promise<void>;
}

export const DeleteMessageModal: React.FC<DeleteMessageModalProps> = ({
  isOpen,
  onClose,
  message,
  canDeleteForEveryone,
  onDelete,
}) => {
  const [selectedOption, setSelectedOption] = useState<'self' | 'everyone'>('self');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen || !message) return null;

  const handleDeleteSubmit = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await onDelete(selectedOption);
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to delete message');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-sm bg-[#161E1A] border border-[#24322B] rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-[#24322B] flex items-center justify-between bg-[#0F1411]/60">
          <div className="flex items-center gap-2 text-white">
            <div className="w-8 h-8 rounded-full bg-red-900/30 border border-red-800/40 flex items-center justify-center text-red-400">
              <Trash2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Delete Message</h2>
              <p className="text-[11px] text-[#9AAFA5]">Choose deletion scope</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#9AAFA5] hover:text-white hover:bg-[#24322B] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content & Options */}
        <div className="p-4 space-y-3">
          {errorMessage && (
            <div className="p-2.5 rounded-lg bg-red-950/40 border border-red-800/50 text-red-300 text-xs">
              {errorMessage}
            </div>
          )}

          <div className="space-y-2">
            {/* Delete for me */}
            <label
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                selectedOption === 'self'
                  ? 'bg-[#0F5A38]/20 border-[#419E70]/40 text-white'
                  : 'bg-[#1D2823]/40 border-[#24322B] text-[#9AAFA5] hover:bg-[#1D2823]'
              }`}
            >
              <input
                type="radio"
                name="deleteOption"
                value="self"
                checked={selectedOption === 'self'}
                onChange={() => setSelectedOption('self')}
                className="mt-0.5 accent-[#0F5A38]"
              />
              <div className="text-xs">
                <p className="font-semibold text-white">Delete for me</p>
                <p className="text-[11px] text-[#9AAFA5] mt-0.5">
                  This message will be removed from your view on all your devices.
                </p>
              </div>
            </label>

            {/* Delete for everyone */}
            {canDeleteForEveryone && (
              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                  selectedOption === 'everyone'
                    ? 'bg-red-950/30 border-red-800/50 text-white'
                    : 'bg-[#1D2823]/40 border-[#24322B] text-[#9AAFA5] hover:bg-[#1D2823]'
                }`}
              >
                <input
                  type="radio"
                  name="deleteOption"
                  value="everyone"
                  checked={selectedOption === 'everyone'}
                  onChange={() => setSelectedOption('everyone')}
                  className="mt-0.5 accent-red-600"
                />
                <div className="text-xs">
                  <p className="font-semibold text-white">Delete for everyone</p>
                  <p className="text-[11px] text-[#9AAFA5] mt-0.5">
                    Replaces the message with a tombstone for all participants in this chat.
                  </p>
                </div>
              </label>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[#24322B] bg-[#0F1411]/60 flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleDeleteSubmit}
            disabled={isSubmitting}
            leftIcon={isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
          >
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
};
