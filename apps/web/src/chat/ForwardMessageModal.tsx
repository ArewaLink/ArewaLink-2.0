import React, { useState } from 'react';
import {
  Share2,
  Search,
  Check,
  X,
  Loader2,
  Users,
  User,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import {
  Button,
  Input,
  Avatar,
  Badge,
} from '../../../../packages/design-system/src/index.ts';
import {
  ConversationSummaryItem,
  ConversationType,
  Message,
  MessageType,
} from '../../../../packages/shared-types/src/index.ts';

interface ForwardMessageModalProps {
  isOpen: boolean;
  onClose: () => void;
  messageToForward: Message | null;
  conversations: ConversationSummaryItem[];
  onForward: (targetConversationIds: string[]) => Promise<void>;
}

export const ForwardMessageModal: React.FC<ForwardMessageModalProps> = ({
  isOpen,
  onClose,
  messageToForward,
  conversations,
  onForward,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen || !messageToForward) return null;

  const filteredConversations = conversations.filter((c) =>
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const toggleTarget = (conversationId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(conversationId)) {
        return prev.filter((id) => id !== conversationId);
      } else {
        if (prev.length >= 10) return prev; // max 10
        return [...prev, conversationId];
      }
    });
  };

  const handleForwardSubmit = async () => {
    if (selectedIds.length === 0) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await onForward(selectedIds);
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to forward message');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-[#161E1A] border border-[#24322B] rounded-2xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh]">
        {/* Header */}
        <div className="p-4 border-b border-[#24322B] flex items-center justify-between bg-[#0F1411]/60">
          <div className="flex items-center gap-2 text-white">
            <div className="w-8 h-8 rounded-full bg-[#0F5A38]/30 border border-[#0F5A38]/50 flex items-center justify-center text-[#D4AF37]">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Forward Message</h2>
              <p className="text-[11px] text-[#9AAFA5]">Select up to 10 conversations</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#9AAFA5] hover:text-white hover:bg-[#24322B] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message Preview Snippet */}
        <div className="p-3 bg-[#0F1411]/40 border-b border-[#24322B] flex items-start gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-[#24322B] flex items-center justify-center text-[#D4AF37] shrink-0 mt-0.5">
            {messageToForward.attachments && messageToForward.attachments.length > 0 ? (
              <ImageIcon className="w-3.5 h-3.5" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] uppercase font-semibold tracking-wider text-[#D4AF37]">
              Forwarding Content
            </p>
            <p className="text-xs text-[#F0F4F2] truncate mt-0.5">
              {messageToForward.content ||
                (messageToForward.attachments ? `${messageToForward.attachments.length} attachment(s)` : 'Message')}
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="p-3 border-b border-[#24322B]">
          <Input
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4 text-[#9AAFA5]" />}
          />
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="m-3 p-2.5 rounded-lg bg-red-950/40 border border-red-800/50 text-red-300 text-xs">
            {errorMessage}
          </div>
        )}

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1 divide-y divide-[#24322B]/30">
          {filteredConversations.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#9AAFA5]">
              No conversations found.
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const isSelected = selectedIds.includes(conv.id);
              const isGroup = conv.type === ConversationType.GROUP;

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => toggleTarget(conv.id)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors ${
                    isSelected
                      ? 'bg-[#0F5A38]/20 border border-[#419E70]/40'
                      : 'hover:bg-[#1D2823] border border-transparent'
                  }`}
                >
                  <div className="relative">
                    <Avatar name={conv.title} size="sm" />
                    {isGroup && (
                      <div className="absolute -bottom-1 -right-1 bg-[#D4AF37] text-[#141D18] rounded-full p-0.5">
                        <Users className="w-2.5 h-2.5" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white truncate">
                        {conv.title}
                      </span>
                      {isGroup && (
                        <Badge variant="primary" size="sm">
                          Group
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-[#9AAFA5] truncate">
                      {isGroup ? `${conv.memberCount || 0} members` : 'Direct message'}
                    </p>
                  </div>

                  <div
                    className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-[#0F5A38] border-[#419E70] text-white'
                        : 'border-[#3D5247] bg-black/20'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[#24322B] bg-[#0F1411]/60 flex items-center justify-between">
          <span className="text-xs text-[#9AAFA5]">
            {selectedIds.length} / 10 selected
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleForwardSubmit}
              disabled={selectedIds.length === 0 || isSubmitting}
              leftIcon={isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
            >
              Forward
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
