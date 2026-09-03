import React, { useState, useEffect } from 'react';
import {
  Users,
  Shield,
  Crown,
  UserPlus,
  UserMinus,
  Settings,
  LogOut,
  Trash2,
  Edit2,
  Check,
  X,
  Loader2,
  AlertTriangle,
  ArrowRightLeft,
} from 'lucide-react';
import {
  Button,
  Avatar,
  Badge,
} from '../../../../packages/design-system/src/index.ts';
import {
  Conversation,
  ConversationMember,
  ConversationMemberRole,
  UpdateGroupConversationDTO,
} from '../../../../packages/shared-types/src/index.ts';
import { ConversationsModule } from '../../../api/src/modules/conversations/conversations.module.ts';
import { ContactsModule } from '../../../api/src/modules/contacts/contacts.module.ts';

interface GroupInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: Conversation;
  currentUserId: string;
  authHeader?: string;
  onConversationUpdated: (updated: Conversation) => void;
  onLeftOrDisbanded: () => void;
}

export const GroupInfoModal: React.FC<GroupInfoModalProps> = ({
  isOpen,
  onClose,
  conversation,
  currentUserId,
  authHeader,
  onConversationUpdated,
  onLeftOrDisbanded,
}) => {
  const [activeTab, setActiveTab] = useState<'members' | 'settings' | 'add-members'>('members');
  const [members, setMembers] = useState<ConversationMember[]>(conversation.members || []);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Edit Group Info state
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [editTitle, setEditTitle] = useState(conversation.title || '');
  const [editDescription, setEditDescription] = useState(conversation.description || '');
  const [isSavingInfo, setIsSavingInfo] = useState(false);

  // Settings state
  const [onlyAdminsCanPost, setOnlyAdminsCanPost] = useState(conversation.settings?.onlyAdminsCanPost ?? false);
  const [onlyAdminsCanInvite, setOnlyAdminsCanInvite] = useState(conversation.settings?.onlyAdminsCanInvite ?? false);
  const [onlyAdminsCanEditInfo, setOnlyAdminsCanEditInfo] = useState(conversation.settings?.onlyAdminsCanEditInfo ?? false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Add Members state
  const [discoverableUsers, setDiscoverableUsers] = useState<any[]>([]);
  const [selectedToAdd, setSelectedToAdd] = useState<string[]>([]);
  const [isAddingMembers, setIsAddingMembers] = useState(false);

  // Ownership transfer & leave confirmation
  const [isConfirmingTransfer, setIsConfirmingTransfer] = useState<string | null>(null);
  const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState<string>('');
  const [isConfirmingDisband, setIsConfirmingDisband] = useState(false);
  const [isActionLoading, setIsActionLoading] = useState(false);

  const convController = ConversationsModule.getController();
  const contactsController = ContactsModule.getController();

  const callerMember = members.find((m) => m.userId === currentUserId);
  const isOwner = callerMember?.role === ConversationMemberRole.OWNER;
  const isAdmin = callerMember?.role === ConversationMemberRole.ADMIN;
  const isOwnerOrAdmin = isOwner || isAdmin;
  const canEditInfo = isOwnerOrAdmin || !conversation.settings?.onlyAdminsCanEditInfo;
  const canInvite = isOwnerOrAdmin || !conversation.settings?.onlyAdminsCanInvite;

  const loadMembers = async () => {
    if (!authHeader) return;
    setIsLoadingMembers(true);
    try {
      const res = await convController.getGroupMembers(authHeader, conversation.id);
      if (res.success && res.data) {
        setMembers(res.data);
      }
    } catch (e) {
      console.error('Failed to load group members', e);
    } finally {
      setIsLoadingMembers(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadMembers();
      setEditTitle(conversation.title || '');
      setEditDescription(conversation.description || '');
      setOnlyAdminsCanPost(conversation.settings?.onlyAdminsCanPost ?? false);
      setOnlyAdminsCanInvite(conversation.settings?.onlyAdminsCanInvite ?? false);
      setOnlyAdminsCanEditInfo(conversation.settings?.onlyAdminsCanEditInfo ?? false);
      setIsEditingInfo(false);
      setErrorMessage(null);
      setSuccessMessage(null);
      setSelectedToAdd([]);
    }
  }, [isOpen, conversation]);

  const handleSaveInfo = async () => {
    if (!authHeader) return;
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      setErrorMessage('Group name cannot be empty.');
      return;
    }

    setIsSavingInfo(true);
    setErrorMessage(null);

    const dto: UpdateGroupConversationDTO = {
      title: cleanTitle,
      description: editDescription.trim() || undefined,
    };

    try {
      const res = await convController.updateGroup(authHeader, conversation.id, dto);
      if (res.success && res.data) {
        onConversationUpdated(res.data);
        setIsEditingInfo(false);
        setSuccessMessage('Group information updated.');
      } else {
        const msg = !res.success && 'error' in res ? res.error.message : 'Failed to update info';
        setErrorMessage(msg);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error updating group');
    } finally {
      setIsSavingInfo(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!authHeader || !isOwnerOrAdmin) return;
    setIsSavingSettings(true);
    setErrorMessage(null);

    const dto: UpdateGroupConversationDTO = {
      settings: {
        onlyAdminsCanPost,
        onlyAdminsCanInvite,
        onlyAdminsCanEditInfo,
      },
    };

    try {
      const res = await convController.updateGroup(authHeader, conversation.id, dto);
      if (res.success && res.data) {
        onConversationUpdated(res.data);
        setSuccessMessage('Group settings updated successfully.');
      } else {
        const msg = !res.success && 'error' in res ? res.error.message : 'Failed to update settings';
        setErrorMessage(msg);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error updating settings');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleOpenAddMembers = async () => {
    setActiveTab('add-members');
    setSelectedToAdd([]);
    if (!authHeader) return;
    const res: any = await contactsController.searchUsers(authHeader, '');
    if (res.success && res.data) {
      const existingUserIds = new Set(members.map((m) => m.userId));
      setDiscoverableUsers(res.data.users.filter((u: any) => !existingUserIds.has(u.id)));
    }
  };

  const handleAddSelectedMembers = async () => {
    if (!authHeader || selectedToAdd.length === 0) return;
    setIsAddingMembers(true);
    setErrorMessage(null);

    try {
      const res = await convController.addGroupMembers(authHeader, conversation.id, {
        memberUserIds: selectedToAdd,
      });
      if (res.success && res.data) {
        onConversationUpdated(res.data.conversation);
        setMembers(res.data.conversation.members);
        setActiveTab('members');
        setSuccessMessage(`Added ${res.data.addedMembers.length} member(s).`);
      } else {
        const msg = !res.success && 'error' in res ? res.error.message : 'Failed to add members';
        setErrorMessage(msg);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error adding members');
    } finally {
      setIsAddingMembers(false);
    }
  };

  const handleUpdateRole = async (
    targetUserId: string,
    newRole: ConversationMemberRole.ADMIN | ConversationMemberRole.MEMBER
  ) => {
    if (!authHeader || !isOwner) return;
    setIsActionLoading(true);
    setErrorMessage(null);

    try {
      const res = await convController.updateMemberRole(authHeader, conversation.id, targetUserId, {
        role: newRole,
      });
      if (res.success && res.data) {
        setMembers((prev) =>
          prev.map((m) => (m.userId === targetUserId ? { ...m, role: newRole } : m))
        );
        setSuccessMessage(`Updated member role to ${newRole}.`);
      } else {
        const msg = !res.success && 'error' in res ? res.error.message : 'Failed to update role';
        setErrorMessage(msg);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error updating member role');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleTransferOwnership = async (newOwnerId: string) => {
    if (!authHeader || !isOwner) return;
    setIsActionLoading(true);
    setErrorMessage(null);

    try {
      const res = await convController.transferGroupOwnership(authHeader, conversation.id, {
        newOwnerUserId: newOwnerId,
      });
      if (res.success && res.data) {
        onConversationUpdated(res.data);
        setMembers(res.data.members);
        setIsConfirmingTransfer(null);
        setSuccessMessage('Group ownership successfully transferred.');
      } else {
        const msg = !res.success && 'error' in res ? res.error.message : 'Failed to transfer ownership';
        setErrorMessage(msg);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error transferring ownership');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleRemoveMember = async (targetUserId: string) => {
    if (!authHeader) return;
    setIsActionLoading(true);
    setErrorMessage(null);

    try {
      const res = await convController.removeGroupMember(authHeader, conversation.id, targetUserId);
      if (res.success) {
        setMembers((prev) => prev.filter((m) => m.userId !== targetUserId));
        setSuccessMessage('Member removed from group.');
      } else {
        const msg = !res.success && 'error' in res ? res.error.message : 'Failed to remove member';
        setErrorMessage(msg);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error removing member');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (!authHeader) return;
    setIsActionLoading(true);
    setErrorMessage(null);

    try {
      const dto = isOwner && members.length > 1 ? { newOwnerUserId: transferTargetId } : undefined;
      const res = await convController.leaveGroup(authHeader, conversation.id, dto);
      if (res.success) {
        onLeftOrDisbanded();
        onClose();
      } else {
        const msg = !res.success && 'error' in res ? res.error.message : 'Failed to leave group';
        setErrorMessage(msg);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error leaving group');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDisbandGroup = async () => {
    if (!authHeader || !isOwner) return;
    setIsActionLoading(true);
    setErrorMessage(null);

    try {
      const res = await convController.disbandGroup(authHeader, conversation.id);
      if (res.success) {
        onLeftOrDisbanded();
        onClose();
      } else {
        const msg = !res.success && 'error' in res ? res.error.message : 'Failed to disband group';
        setErrorMessage(msg);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error disbanding group');
    } finally {
      setIsActionLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-[#161E1A] border border-[#24322B] rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl animate-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#24322B]">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#D4AF37]" />
            Group Information
          </h3>
          <button
            onClick={onClose}
            className="text-[#9AAFA5] hover:text-white text-sm p-1 rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notifications */}
        {errorMessage && (
          <div className="p-2.5 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-400 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-xs text-emerald-400 flex items-center gap-2">
            <Check className="w-4 h-4 flex-shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* Group Identity Card */}
          <div className="p-3.5 bg-[#0F1411] rounded-xl border border-[#24322B] flex items-start gap-3">
            <Avatar name={conversation.title} size="lg" />
            <div className="flex-1 min-w-0">
              {isEditingInfo ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    maxLength={100}
                    className="w-full px-2.5 py-1 text-xs bg-[#161E1A] text-white rounded border border-[#24322B] focus:outline-none focus:border-[#D4AF37]"
                    placeholder="Group Title"
                  />
                  <textarea
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    maxLength={500}
                    rows={2}
                    className="w-full px-2.5 py-1 text-xs bg-[#161E1A] text-white rounded border border-[#24322B] focus:outline-none focus:border-[#D4AF37] resize-none"
                    placeholder="Group Description"
                  />
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={handleSaveInfo}
                      disabled={isSavingInfo}
                    >
                      {isSavingInfo ? 'Saving...' : 'Save'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setIsEditingInfo(false)}
                      disabled={isSavingInfo}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-white truncate max-w-[200px]">
                      {conversation.title}
                    </h4>
                    {canEditInfo && (
                      <button
                        onClick={() => setIsEditingInfo(true)}
                        className="text-[#9AAFA5] hover:text-[#D4AF37] text-xs p-1"
                        title="Edit Group Info"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {conversation.description ? (
                    <p className="text-xs text-[#9AAFA5] mt-1 line-clamp-2">
                      {conversation.description}
                    </p>
                  ) : (
                    <p className="text-xs text-[#677E73] italic mt-1">No description set.</p>
                  )}
                  <div className="flex items-center gap-2 mt-2">
                    <Badge variant="secondary" size="sm">
                      {members.length} member{members.length === 1 ? '' : 's'}
                    </Badge>
                    {isOwner && <Badge variant="primary" size="sm">Owner</Badge>}
                    {isAdmin && <Badge variant="accent" size="sm">Admin</Badge>}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-[#24322B] text-xs">
            <button
              onClick={() => setActiveTab('members')}
              className={`flex-1 py-2 font-semibold text-center border-b-2 transition-colors ${
                activeTab === 'members'
                  ? 'border-[#D4AF37] text-white'
                  : 'border-transparent text-[#9AAFA5] hover:text-white'
              }`}
            >
              Members ({members.length})
            </button>
            {isOwnerOrAdmin && (
              <button
                onClick={() => setActiveTab('settings')}
                className={`flex-1 py-2 font-semibold text-center border-b-2 transition-colors ${
                  activeTab === 'settings'
                    ? 'border-[#D4AF37] text-white'
                    : 'border-transparent text-[#9AAFA5] hover:text-white'
                }`}
              >
                Settings
              </button>
            )}
            {canInvite && (
              <button
                onClick={handleOpenAddMembers}
                className={`flex-1 py-2 font-semibold text-center border-b-2 transition-colors ${
                  activeTab === 'add-members'
                    ? 'border-[#D4AF37] text-white'
                    : 'border-transparent text-[#9AAFA5] hover:text-white'
                }`}
              >
                + Add
              </button>
            )}
          </div>

          {/* TAB 1: MEMBERS */}
          {activeTab === 'members' && (
            <div className="space-y-2">
              <div className="divide-y divide-[#24322B]/40 max-h-60 overflow-y-auto pr-1">
                {isLoadingMembers ? (
                  <div className="p-4 text-center text-xs text-[#9AAFA5] flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                    Loading members...
                  </div>
                ) : (
                  members.map((m) => {
                    const isTargetOwner = m.role === ConversationMemberRole.OWNER;
                    const isTargetAdmin = m.role === ConversationMemberRole.ADMIN;
                    const isSelf = m.userId === currentUserId;
                    const displayName = m.user?.fullName || m.userId;
                    const handle = m.user?.handle || 'user';

                    return (
                      <div
                        key={m.userId}
                        className="py-2.5 flex items-center justify-between hover:bg-[#0F1411]/50 rounded-lg px-2 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={displayName} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-white truncate max-w-[120px]">
                                {displayName}
                              </span>
                              {isSelf && <span className="text-[10px] text-[#D4AF37]">(You)</span>}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] text-[#9AAFA5]">@{handle}</span>
                              {isTargetOwner ? (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] flex items-center gap-0.5">
                                  <Crown className="w-2.5 h-2.5" /> Owner
                                </span>
                              ) : isTargetAdmin ? (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-[#10B981]/20 text-[#10B981] flex items-center gap-0.5">
                                  <Shield className="w-2.5 h-2.5" /> Admin
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {/* Action buttons on member */}
                        <div className="flex items-center gap-1">
                          {isOwner && !isSelf && (
                            <>
                              {isTargetAdmin ? (
                                <button
                                  onClick={() => handleUpdateRole(m.userId, ConversationMemberRole.MEMBER)}
                                  className="text-[10px] text-[#9AAFA5] hover:text-white px-2 py-1 bg-[#161E1A] hover:bg-[#24322B] rounded border border-[#24322B]"
                                  title="Demote to Member"
                                >
                                  Demote
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleUpdateRole(m.userId, ConversationMemberRole.ADMIN)}
                                  className="text-[10px] text-[#10B981] hover:text-white px-2 py-1 bg-[#161E1A] hover:bg-[#10B981]/20 rounded border border-[#24322B]"
                                  title="Promote to Admin"
                                >
                                  Make Admin
                                </button>
                              )}

                              <button
                                onClick={() => setIsConfirmingTransfer(m.userId)}
                                className="text-[10px] text-[#D4AF37] hover:text-white px-2 py-1 bg-[#161E1A] hover:bg-[#D4AF37]/20 rounded border border-[#24322B]"
                                title="Transfer Ownership"
                              >
                                Transfer
                              </button>
                            </>
                          )}

                          {/* Remove button */}
                          {!isSelf && (isOwner || (isAdmin && !isTargetOwner && !isTargetAdmin)) && (
                            <button
                              onClick={() => handleRemoveMember(m.userId)}
                              className="p-1 text-[#9AAFA5] hover:text-red-400 transition-colors"
                              title="Remove from group"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Ownership transfer confirmation banner */}
              {isConfirmingTransfer && (
                <div className="p-3 bg-[#D4AF37]/10 border border-[#D4AF37]/30 rounded-lg text-xs space-y-2">
                  <p className="text-white font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-[#D4AF37]" />
                    Transfer Group Ownership?
                  </p>
                  <p className="text-[#9AAFA5]">
                    You will step down to an administrator and lose exclusive owner controls.
                  </p>
                  <div className="flex justify-end gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setIsConfirmingTransfer(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleTransferOwnership(isConfirmingTransfer)}
                      disabled={isActionLoading}
                    >
                      Confirm Transfer
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SETTINGS */}
          {activeTab === 'settings' && isOwnerOrAdmin && (
            <div className="space-y-3 p-3 bg-[#0F1411] rounded-lg border border-[#24322B]">
              <h4 className="text-xs font-semibold text-white flex items-center gap-1.5 mb-2">
                <Settings className="w-3.5 h-3.5 text-[#D4AF37]" />
                Permissions & Controls
              </h4>

              <label className="flex items-center justify-between text-xs text-[#9AAFA5] cursor-pointer hover:text-white py-1">
                <div>
                  <span className="block font-medium text-white">Only Admins Can Post</span>
                  <span className="text-[11px] text-[#677E73]">Restricts messaging to Owner & Admins only</span>
                </div>
                <input
                  type="checkbox"
                  checked={onlyAdminsCanPost}
                  onChange={(e) => setOnlyAdminsCanPost(e.target.checked)}
                  className="rounded border-[#24322B] text-[#0F5A38] focus:ring-[#D4AF37]"
                />
              </label>

              <label className="flex items-center justify-between text-xs text-[#9AAFA5] cursor-pointer hover:text-white py-1">
                <div>
                  <span className="block font-medium text-white">Only Admins Can Invite</span>
                  <span className="text-[11px] text-[#677E73]">Members cannot add new participants</span>
                </div>
                <input
                  type="checkbox"
                  checked={onlyAdminsCanInvite}
                  onChange={(e) => setOnlyAdminsCanInvite(e.target.checked)}
                  className="rounded border-[#24322B] text-[#0F5A38] focus:ring-[#D4AF37]"
                />
              </label>

              <label className="flex items-center justify-between text-xs text-[#9AAFA5] cursor-pointer hover:text-white py-1">
                <div>
                  <span className="block font-medium text-white">Only Admins Can Edit Info</span>
                  <span className="text-[11px] text-[#677E73]">Title, description, and avatar modifications</span>
                </div>
                <input
                  type="checkbox"
                  checked={onlyAdminsCanEditInfo}
                  onChange={(e) => setOnlyAdminsCanEditInfo(e.target.checked)}
                  className="rounded border-[#24322B] text-[#0F5A38] focus:ring-[#D4AF37]"
                />
              </label>

              <div className="pt-2 border-t border-[#24322B] flex justify-end">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleSaveSettings}
                  disabled={isSavingSettings}
                  rightIcon={isSavingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : undefined}
                >
                  {isSavingSettings ? 'Saving...' : 'Save Settings'}
                </Button>
              </div>
            </div>
          )}

          {/* TAB 3: ADD MEMBERS */}
          {activeTab === 'add-members' && canInvite && (
            <div className="space-y-3">
              <p className="text-xs text-[#9AAFA5]">
                Select contacts to add to <span className="text-white font-medium">{conversation.title}</span>:
              </p>

              <div className="max-h-52 overflow-y-auto divide-y divide-[#24322B]/40 rounded-lg border border-[#24322B] bg-[#0F1411]">
                {discoverableUsers.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#677E73]">
                    No eligible contacts available to add.
                  </div>
                ) : (
                  discoverableUsers.map((u) => {
                    const isSelected = selectedToAdd.includes(u.id);
                    return (
                      <div
                        key={u.id}
                        onClick={() =>
                          setSelectedToAdd((prev) =>
                            prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                          )
                        }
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
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            isSelected
                              ? 'bg-[#D4AF37] border-[#D4AF37] text-[#141D18]'
                              : 'border-[#24322B]'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setActiveTab('members')}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={selectedToAdd.length === 0 || isAddingMembers}
                  onClick={handleAddSelectedMembers}
                  rightIcon={isAddingMembers ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                >
                  {isAddingMembers ? 'Adding...' : `Add (${selectedToAdd.length})`}
                </Button>
              </div>
            </div>
          )}

          {/* DANGER ZONE: LEAVE & DISBAND */}
          <div className="pt-3 border-t border-[#24322B] space-y-2">
            {!isConfirmingLeave && !isConfirmingDisband ? (
              <div className="flex items-center justify-between">
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                  leftIcon={<LogOut className="w-3.5 h-3.5" />}
                  onClick={() => setIsConfirmingLeave(true)}
                >
                  Leave Group
                </Button>

                {isOwner && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-500 hover:text-red-400 hover:bg-red-500/10"
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => setIsConfirmingDisband(true)}
                  >
                    Disband Group
                  </Button>
                )}
              </div>
            ) : isConfirmingLeave ? (
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs space-y-2">
                <p className="text-white font-semibold">Are you sure you want to leave this group?</p>
                {isOwner && members.length > 1 && (
                  <div className="space-y-1">
                    <p className="text-amber-400 text-[11px]">
                      As the Owner, you must designate a new Owner before leaving:
                    </p>
                    <select
                      value={transferTargetId}
                      onChange={(e) => setTransferTargetId(e.target.value)}
                      className="w-full px-2 py-1 text-xs bg-[#161E1A] text-white rounded border border-[#24322B]"
                    >
                      <option value="">Select new Owner...</option>
                      {members
                        .filter((m) => m.userId !== currentUserId)
                        .map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {m.user?.fullName || m.userId} (@{m.user?.handle || 'user'})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setIsConfirmingLeave(false)}
                    disabled={isActionLoading}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={handleLeaveGroup}
                    disabled={(isOwner && members.length > 1 && !transferTargetId) || isActionLoading}
                  >
                    Confirm Leave
                  </Button>
                </div>
              </div>
            ) : isConfirmingDisband ? (
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs space-y-2">
                <p className="text-white font-semibold flex items-center gap-1.5 text-red-400">
                  <AlertTriangle className="w-4 h-4" />
                  Disband Group Conversation?
                </p>
                <p className="text-[#9AAFA5]">
                  This will permanently terminate the group for all participants.
                </p>
                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setIsConfirmingDisband(false)}
                    disabled={isActionLoading}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={handleDisbandGroup}
                    disabled={isActionLoading}
                  >
                    Confirm Disband
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
