import { ApiResponseEnvelope, UserProfile, Conversation, Message } from '../../shared-types/src/index.ts';

export interface ApiClientConfig {
  baseUrl: string;
  getAuthToken?: () => Promise<string | null> | string | null;
  onUnauthorized?: () => void;
}

export interface SendMessageDto {
  conversationId: string;
  content?: string;
  type?: string;
  replyToId?: string;
  clientMessageId?: string;
  attachmentIds?: string[];
}

export interface CreateConversationDto {
  type: 'direct' | 'group';
  recipientId?: string;
  title?: string;
  memberIds?: string[];
}
