import { MessageType, MessageStatus } from './enums.ts';
import { UserProfile } from './user.ts';

export interface MessageAttachment {
  id: string;
  url: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  thumbnailUrl?: string;
  duration?: number; // for audio/video in seconds
  width?: number;
  height?: number;
  mediaCategory?: string;
}

export const APPROVED_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉', '👏', '💯'] as const;
export type ApprovedReactionEmoji = typeof APPROVED_REACTIONS[number];

export interface MessageReaction {
  id?: string;
  messageId?: string;
  conversationId?: string;
  emoji: string;
  userId: string;
  user?: UserProfile;
  createdAt: string;
}

export type LinkPreviewStatus = 'ready' | 'failed';

export interface LinkPreview {
  url: string;
  canonicalUrl?: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  siteName?: string;
  domain: string;
  fetchedAt: string;
  expiresAt: string;
  status: LinkPreviewStatus;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  sender?: UserProfile;
  content: string;
  type: MessageType;
  status: MessageStatus;
  clientMessageId?: string;
  attachments?: MessageAttachment[];
  linkPreview?: LinkPreview;
  reactions?: MessageReaction[];
  replyToId?: string;
  replyTo?: Message;
  isEdited: boolean;
  editedAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deletedFor?: string[]; // user IDs for whom this message is hidden (delete-for-me)
  isForwarded?: boolean;
  forwardedFromMessageId?: string;
  deliveredAt?: string;
  readAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SendMessageDTO {
  content?: string;
  type?: MessageType;
  clientMessageId?: string;
  replyToId?: string;
  attachmentIds?: string[];
}

export interface EditMessageDTO {
  content: string;
}

export interface DeleteMessageDTO {
  deleteFor: 'self' | 'everyone';
}

export interface ReactMessageDTO {
  emoji: string;
}

export interface ForwardMessageDTO {
  targetConversationIds: string[];
}

export interface MessageRecipientStatus {
  userId: string;
  user?: UserProfile;
  status: 'sent' | 'delivered' | 'read';
  deliveredAt?: string;
  readAt?: string;
}

export interface MessageDetailsResponse {
  message: Message;
  recipientStatuses: MessageRecipientStatus[];
}

export interface PaginatedMessagesResult {
  messages: Message[];
  nextCursor?: string;
  hasMore: boolean;
  totalCount?: number;
}

