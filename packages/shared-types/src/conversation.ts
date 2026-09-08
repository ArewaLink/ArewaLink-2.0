import { ConversationType, ConversationMemberRole, DisappearingMessageDuration } from './enums.ts';
import { UserProfile } from './user.ts';
import { Message } from './message.ts';

export interface GroupSettings {
  onlyAdminsCanPost: boolean;
  onlyAdminsCanInvite: boolean;
  onlyAdminsCanEditInfo: boolean;
}

export interface ConversationMember {
  id: string;
  conversationId: string;
  userId: string;
  user?: UserProfile;
  role: ConversationMemberRole;
  joinedAt: string;
  leftAt?: string;
  status: 'active' | 'left' | 'removed';
  invitedBy?: string;
  lastReadMessageId?: string;
  lastReadAt?: string;
  isMuted: boolean;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  title?: string;
  description?: string;
  avatarUrl?: string;
  createdBy: string;
  ownerId?: string;
  status?: 'active' | 'archived' | 'disbanded';
  settings?: GroupSettings;
  directKey?: string;
  members: ConversationMember[];
  memberCount?: number;
  otherParticipant?: UserProfile;
  lastMessage?: Message;
  unreadCount?: number;
  createdAt: string;
  updatedAt: string;
  disappearingDuration?: DisappearingMessageDuration;
  disappearingConfiguredBy?: string;
  disappearingConfiguredAt?: string;
}

export interface UpdateDisappearingMessagesDTO {
  duration: DisappearingMessageDuration;
}

export interface CreateDirectConversationDTO {
  targetUserId: string;
}

export interface CreateGroupConversationDTO {
  title: string;
  description?: string;
  avatarUrl?: string;
  memberUserIds: string[];
  settings?: Partial<GroupSettings>;
}

export interface UpdateGroupConversationDTO {
  title?: string;
  description?: string;
  avatarUrl?: string;
  settings?: Partial<GroupSettings>;
}

export interface AddGroupMembersDTO {
  memberUserIds: string[];
}

export interface UpdateMemberRoleDTO {
  role: ConversationMemberRole.ADMIN | ConversationMemberRole.MEMBER;
}

export interface TransferGroupOwnershipDTO {
  newOwnerUserId: string;
}

export interface LeaveGroupDTO {
  newOwnerUserId?: string;
}

export interface ConversationSummaryItem {
  id: string;
  type: ConversationType;
  title: string;
  description?: string;
  avatarUrl?: string;
  memberCount?: number;
  ownerId?: string;
  otherParticipant?: UserProfile;
  lastMessage?: {
    id: string;
    content: string;
    senderId: string;
    senderHandle?: string;
    createdAt: string;
    type: string;
    status: string;
  };
  unreadCount: number;
  isMuted: boolean;
  updatedAt: string;
  createdAt: string;
}


