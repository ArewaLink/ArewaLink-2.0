import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Check,
  X,
  Shield,
  Loader2,
  Lock,
  UserPlus,
} from 'lucide-react';
import {
  Button,
  Input,
  Avatar,
  Badge,
} from '../../../../packages/design-system/src/index.ts';
import {
  Conversation,
  CreateGroupConversationDTO,
} from '../../../../packages/shared-types/src/index.ts';
import { ConversationsModule } from '../../../api/src/modules/conversations/conversations.module.ts';
import { ContactsModule } from '../../../api/src/modules/contacts/contacts.module.ts';

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGroupCreated: (conversation: Conversation) => void;
  currentUserId: string;
  authHeader?: string;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  isOpen,
  onClose,
  onGroupCreated,
  currentUserId,
  authHeader,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [availableUsers, setAvailableUsers] = useState<any[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [onlyAdminsCanPost, setOnlyAdminsCanPost] = useState(false);
  const [onlyAdminsCanInvite, setOnlyAdminsCanInvite] = useState(false);
  const [onlyAdminsCanEditInfo, setOnlyAdminsCanEditInfo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const convController = ConversationsModule.getController();
  const contactsController = ContactsModule.getController();

  useEffect(() => {
    if (!isOpen || !authHeader) return;
    setTitle('');
    setDescription('');
    setAvatarUrl('');
    setSelectedUserIds([]);
    setErrorMessage(null);

    // Load discoverable users
    contactsController.searchUsers(authHeader, '').then((res: any) => {
      if (res.success && res.data) {
        setAvailableUsers(res.data.users.filter((u: any) => u.id !== currentUserId));
      }
    });
  }, [isOpen, authHeader, currentUserId]);

  const handleSearch = async (q: string) => {
    setSearchQuery(q);
    if (!authHeader) return;
    try {
      const res = await contactsController.searchUsers(authHeader, q);
      if (res.success && res.data) {
        setAvailableUsers(res.data.users.filter((u: any) => u.id !== currentUserId));
      }
    } catch (e) {
      console.error('Failed to search users', e);
    }
  };

  const toggleUserSelection = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authHeader) return;

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMessage('Group name is required.');
      return;
    }

    if (cleanTitle.length > 100) {
      setErrorMessage('Group name must be 100 characters or fewer.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const dto: CreateGroupConversationDTO = {
      title: cleanTitle,
      description: description.trim() || undefined,
      avatarUrl: avatarUrl.trim() || undefined,
      memberUserIds: selectedUserIds,
      settings: {
        onlyAdminsCanPost,
        onlyAdminsCanInvite,
        onlyAdminsCanEditInfo,
      },
    };

    try {
      const res = await convController.createGroupConversation(authHeader, dto);
      if (res.success && res.data) {
        onGroupCreated(res.data);
        onClose();
      } else {
        const msg = !res.success && 'error' in res ? res.error.message : 'Failed to create group';
        setErrorMessage(msg);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error creating group');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-[#161E1A] border border-[#24322B] rounded-xl w-full max-w-lg p-5 space-y-4 shadow-2xl animate-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#24322B]">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#D4AF37]" />
            Create New Group
          </h3>
          <button
            onClick={onClose}
            className="text-[#9AAFA5] hover:text-white text-sm p-1 rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMessage && (
          <div className="p-2.5 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-400">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleCreateGroup} className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* Group Details */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#9AAFA5] mb-1">
                Group Name <span className="text-[#D4AF37]">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Kano Tech Hub Core, Family Circle..."
                maxLength={100}
                required
                className="w-full px-3 py-2 text-xs bg-[#0F1411] text-white placeholder-[#677E73] rounded-lg border border-[#24322B] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#9AAFA5] mb-1">
                Description <span className="text-[#677E73] font-normal">(optional)</span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this group about?"
                maxLength={500}
                rows={2}
                className="w-full px-3 py-2 text-xs bg-[#0F1411] text-white placeholder-[#677E73] rounded-lg border border-[#24322B] focus:outline-none focus:border-[#D4AF37] resize-none"
              />
            </div>
          </div>

          {/* Group Settings / Permissions */}
          <div className="p-3 bg-[#0F1411] rounded-lg border border-[#24322B] space-y-2">
            <h4 className="text-xs font-semibold text-white flex items-center gap-1.5 mb-2">
              <Shield className="w-3.5 h-3.5 text-[#D4AF37]" />
              Group Permissions & Admin Controls
            </h4>

            <label className="flex items-center justify-between text-xs text-[#9AAFA5] cursor-pointer hover:text-white py-1">
              <span>Only Admins Can Post Messages</span>
              <input
                type="checkbox"
                checked={onlyAdminsCanPost}
                onChange={(e) => setOnlyAdminsCanPost(e.target.checked)}
                className="rounded border-[#24322B] text-[#0F5A38] focus:ring-[#D4AF37]"
              />
            </label>

            <label className="flex items-center justify-between text-xs text-[#9AAFA5] cursor-pointer hover:text-white py-1">
              <span>Only Admins Can Invite Members</span>
              <input
                type="checkbox"
                checked={onlyAdminsCanInvite}
                onChange={(e) => setOnlyAdminsCanInvite(e.target.checked)}
                className="rounded border-[#24322B] text-[#0F5A38] focus:ring-[#D4AF37]"
              />
            </label>

            <label className="flex items-center justify-between text-xs text-[#9AAFA5] cursor-pointer hover:text-white py-1">
              <span>Only Admins Can Edit Group Info</span>
              <input
                type="checkbox"
                checked={onlyAdminsCanEditInfo}
                onChange={(e) => setOnlyAdminsCanEditInfo(e.target.checked)}
                className="rounded border-[#24322B] text-[#0F5A38] focus:ring-[#D4AF37]"
              />
            </label>
          </div>

          {/* Member Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#9AAFA5]">
                Add Members ({selectedUserIds.length} selected)
              </label>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#9AAFA5] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="Search contacts to add..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#0F1411] text-white placeholder-[#677E73] rounded-lg border border-[#24322B] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="max-h-44 overflow-y-auto divide-y divide-[#24322B]/40 rounded-lg border border-[#24322B] bg-[#0F1411]">
              {availableUsers.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#677E73]">
                  No contacts found.
                </div>
              ) : (
                availableUsers.map((u) => {
                  const isSelected = selectedUserIds.includes(u.id);
                  return (
                    <div
                      key={u.id}
                      onClick={() => toggleUserSelection(u.id)}
                      className={`p-2 flex items-center justify-between cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#0F5A38]/20' : 'hover:bg-[#161E1A]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Avatar name={u.fullName} size="sm" />
                        <div>
                          <p className="text-xs font-semibold text-white">{u.fullName}</p>
                          <p className="text-[10px] text-[#9AAFA5]">@{u.handle}</p>
                        </div>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          isSelected
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#141D18]'
                            : 'border-[#24322B]'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="pt-3 border-t border-[#24322B] flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={!title.trim() || isSubmitting}
              rightIcon={isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Users className="w-3.5 h-3.5" />}
            >
              {isSubmitting ? 'Creating...' : 'Create Group'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
