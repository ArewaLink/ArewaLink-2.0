import React, { useState, useEffect } from 'react';
import { Info, Check, CheckCheck, Clock, X, Loader2, User } from 'lucide-react';
import { Button, Avatar, Badge } from '../../../../packages/design-system/src/index.ts';
import { Message, MessageDetailsResponse } from '../../../../packages/shared-types/src/index.ts';
import { BrowserMessagesModule as MessagesModule } from '../../../../src/lib/browserApi.ts';

interface MessageDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  message: Message | null;
  conversationId: string | null;
  authHeader?: string;
}

export const MessageDetailsModal: React.FC<MessageDetailsModalProps> = ({
  isOpen,
  onClose,
  message,
  conversationId,
  authHeader,
}) => {
  const [details, setDetails] = useState<MessageDetailsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const messagesController = MessagesModule.getController();

  useEffect(() => {
    if (!isOpen || !message || !conversationId || !authHeader) return;

    const fetchDetails = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const res = await messagesController.getMessageDetails(authHeader, conversationId, message.id);
        if (res.success && res.data) {
          setDetails(res.data);
        } else {
          setErrorMessage(!res.success && 'error' in res ? res.error.message : 'Failed to load details');
        }
      } catch (err: any) {
        setErrorMessage(err?.message || 'Error loading message details');
      } finally {
        setIsLoading(false);
      }
    };

    fetchDetails();
  }, [isOpen, message, conversationId, authHeader]);

  if (!isOpen || !message) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-[#161E1A] border border-[#24322B] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-[#24322B] flex items-center justify-between bg-[#0F1411]/60">
          <div className="flex items-center gap-2 text-white">
            <div className="w-8 h-8 rounded-full bg-[#0F5A38]/30 border border-[#0F5A38]/50 flex items-center justify-center text-[#D4AF37]">
              <Info className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Message Info</h2>
              <p className="text-[11px] text-[#9AAFA5]">Delivery and read receipts</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#9AAFA5] hover:text-white hover:bg-[#24322B] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message Content Preview */}
        <div className="p-3.5 bg-[#0F1411]/40 border-b border-[#24322B]">
          <p className="text-xs text-[#F0F4F2] whitespace-pre-wrap break-words line-clamp-3">
            {message.content || '[Media attachment]'}
          </p>
          <div className="flex items-center gap-3 mt-2 text-[10px] text-[#9AAFA5]">
            <span>Sent: {new Date(message.createdAt).toLocaleString()}</span>
            {message.isEdited && message.editedAt && (
              <span className="text-[#D4AF37]">
                • Edited: {new Date(message.editedAt).toLocaleString()}
              </span>
            )}
          </div>
        </div>

        {/* Content Details */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {isLoading ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-[#9AAFA5]">
              <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
              <span>Fetching recipient receipts...</span>
            </div>
          ) : errorMessage ? (
            <div className="p-3 rounded-lg bg-red-950/40 border border-red-800/50 text-red-300 text-xs">
              {errorMessage}
            </div>
          ) : details ? (
            <div className="space-y-4">
              {/* Read Section */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#419E70]">
                  <CheckCheck className="w-4 h-4" />
                  <span>Read by ({details.recipientStatuses.filter((item) => item.status === 'read').length})</span>
                </div>
                {details.recipientStatuses.filter((item) => item.status === 'read').length === 0 ? (
                  <p className="text-[11px] text-[#9AAFA5] italic pl-5">Not read yet</p>
                ) : (
                  <div className="space-y-1.5 pl-2">
                    {details.recipientStatuses.filter((item) => item.status === 'read').map((item) => (
                      <div
                        key={item.userId}
                        className="flex items-center justify-between p-2 rounded-lg bg-[#1D2823]/40 border border-[#24322B]/60"
                      >
                        <div className="flex items-center gap-2">
                          <Avatar name={item.user?.fullName || item.userId} size="xs" />
                          <span className="text-xs text-white font-medium">
                            {item.user?.fullName || item.userId}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#9AAFA5]">
                          {new Date(item.readAt || '').toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Delivered Section */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9AAFA5]">
                  <Check className="w-4 h-4" />
                  <span>Delivered to ({details.recipientStatuses.filter((item) => item.status === 'delivered' || item.status === 'read').length})</span>
                </div>
                {details.recipientStatuses.filter((item) => item.status === 'delivered' || item.status === 'read').length === 0 ? (
                  <p className="text-[11px] text-[#9AAFA5] italic pl-5">Not delivered yet</p>
                ) : (
                  <div className="space-y-1.5 pl-2">
                    {details.recipientStatuses.filter((item) => item.status === 'delivered' || item.status === 'read').map((item) => (
                      <div
                        key={item.userId}
                        className="flex items-center justify-between p-2 rounded-lg bg-[#1D2823]/40 border border-[#24322B]/60"
                      >
                        <div className="flex items-center gap-2">
                          <Avatar name={item.user?.fullName || item.userId} size="xs" />
                          <span className="text-xs text-white font-medium">
                            {item.user?.fullName || item.userId}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#9AAFA5]">
                          {new Date(item.deliveredAt || '').toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[#24322B] bg-[#0F1411]/60 flex items-center justify-end">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};
