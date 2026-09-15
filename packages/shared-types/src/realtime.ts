import { Message, MessageReaction } from './message.ts';
import { Conversation, ConversationMember } from './conversation.ts';
import { PresenceStatus, CallType, ConversationMemberRole, CallEndReason } from './enums.ts';
import { BroadcastChannel, ChannelPublication, ChannelSubscription } from './channel.ts';
import { JsonValue } from './call.ts';

export interface RealtimeMessageReceivedEvent {
  message: Message;
  conversationId: string;
}

export interface RealtimeConversationCreatedEvent {
  conversation: Conversation;
  recipientId: string;
}

export interface RealtimeTypingIndicatorEvent {
  conversationId: string;
  userId: string;
  isTyping: boolean;
}

export interface RealtimePresenceUpdateEvent {
  userId: string;
  status: PresenceStatus;
  lastSeenAt: string;
}

export interface RealtimeChannelEvent {
  channel: BroadcastChannel;
}

export interface RealtimeChannelSubscriptionEvent {
  channelId: string;
  subscription: ChannelSubscription;
}

export interface RealtimeChannelPublicationEvent {
  channelId: string;
  publication: ChannelPublication;
}

export interface RealtimeMessageStatusUpdateEvent {
  messageId: string;
  conversationId: string;
  status: 'delivered' | 'read';
  userId: string;
  updatedAt: string;
}

export interface RealtimeMessageBatchStatusUpdateEvent {
  messageIds: string[];
  conversationId: string;
  status: 'delivered' | 'read';
  userId: string;
  updatedAt: string;
}

export interface RealtimeRoomSubscribePayload {
  conversationId: string;
}

export interface RealtimeDeliveryReceiptPayload {
  conversationId: string;
  messageIds: string[];
}

export interface RealtimeReadReceiptPayload {
  conversationId: string;
  upToMessageId?: string;
}

export interface RealtimeTypingPayload {
  conversationId: string;
  isTyping: boolean;
}

export interface RealtimeSyncRequestPayload {
  conversationId: string;
  since?: string;
}

export interface RealtimeSyncResponsePayload {
  conversationId: string;
  messages: Message[];
  statusUpdates: {
    messageId: string;
    status: 'delivered' | 'read';
    updatedAt: string;
  }[];
  unreadCount: number;
  lastReadMessageId?: string;
}

export interface RealtimeCallSignalEvent {
  callId: string;
  conversationId: string;
  senderId: string;
  targetUserId: string;
  signalType: 'offer' | 'answer' | 'ice-candidate';
  payload: JsonValue;
}

export interface RealtimeCallIncomingEvent {
  callId: string;
  conversationId: string;
  caller: {
    id: string;
    handle: string;
    displayName: string;
    avatarUrl?: string;
  };
  type: CallType;
  createdAt: string;
}

export interface RealtimeCallRingingEvent {
  callId: string;
  conversationId: string;
  calleeId: string;
}

export interface RealtimeCallAcceptedEvent {
  callId: string;
  conversationId: string;
  calleeId: string;
  deviceId?: string;
}

export interface RealtimeCallConnectingEvent {
  callId: string;
  conversationId: string;
}

export interface RealtimeCallConnectedEvent {
  callId: string;
  conversationId: string;
  answeredAt: string;
}

export interface RealtimeCallEndedEvent {
  callId: string;
  conversationId: string;
  endedBy: string;
  reason: CallEndReason;
  durationSeconds: number;
}

export interface RealtimeCallBusyEvent {
  callId: string;
  calleeId: string;
  reason: string;
}

export interface RealtimeCallTimeoutEvent {
  callId: string;
  conversationId: string;
}

export interface RealtimeCallMediaStateEvent {
  callId: string;
  userId: string;
  isMuted?: boolean;
  isVideoOff?: boolean;
}

export interface RealtimeCallHandledOnOtherDeviceEvent {
  callId: string;
  action: 'accepted' | 'declined';
  handledByDeviceId?: string;
}

export interface RealtimeGroupMemberAddedEvent {
  conversationId: string;
  member: ConversationMember;
  addedBy: string;
}

export interface RealtimeGroupMemberRemovedEvent {
  conversationId: string;
  userId: string;
  removedBy: string;
}

export interface RealtimeGroupMemberLeftEvent {
  conversationId: string;
  userId: string;
}

export interface RealtimeGroupRoleUpdatedEvent {
  conversationId: string;
  userId: string;
  role: ConversationMemberRole;
  updatedBy: string;
}

export interface RealtimeGroupUpdatedEvent {
  conversationId: string;
  conversation: Partial<Conversation>;
  updatedBy: string;
}

export interface RealtimeGroupOwnershipTransferredEvent {
  conversationId: string;
  previousOwnerId: string;
  newOwnerId: string;
}

export interface RealtimeMessageUpdatedEvent {
  messageId: string;
  conversationId: string;
  content: string;
  isEdited: boolean;
  editedAt: string;
  linkPreview?: import('./message.ts').LinkPreview;
  poll?: import('./message.ts').Poll;
  mentions?: import('./message.ts').MessageMention[];
}

export interface RealtimeMessageDeletedEvent {
  messageId: string;
  conversationId: string;
  isDeletedForEveryone: boolean;
  deletedBy: string;
  deletedAt: string;
  deletedFor?: string[];
}

export interface RealtimeMessagePinEvent {
  messageId: string;
  conversationId: string;
  pinned: boolean;
  pinnedBy: string;
  pinnedAt?: string;
}

export interface RealtimeMessageExpiredEvent {
  messageId: string;
  conversationId: string;
  expiredAt: string;
}

export interface RealtimeMessageReactionEvent {
  messageId: string;
  conversationId: string;
  userId: string;
  emoji: string;
  action: 'added' | 'removed' | 'updated';
  reactions: MessageReaction[];
}

export interface RealtimeMessageForwardedEvent {
  messageIds: string[];
  sourceConversationId: string;
  targetConversationIds: string[];
  forwardedBy: string;
}

export interface RealtimeNotificationNewEvent {
  notification: any; // Notification
  unreadCount: number;
}

export interface RealtimeNotificationReadEvent {
  notificationId?: string;
  allRead?: boolean;
  category?: string;
  unreadCount: number;
  userId: string;
  readAt: string;
}

export interface RealtimeNotificationUnreadCountEvent {
  userId: string;
  unreadCount: number;
}


