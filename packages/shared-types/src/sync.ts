import { Message } from './message.ts';

export type SyncEventType = 'message:received' | 'message:updated' | 'message:deleted' | 'message:expired' | 'message:pinned' | 'message:unpinned' | 'message:saved' | 'message:unsaved' | 'message:reaction_updated' | 'poll:vote';

export interface SyncEvent {
  sequence: number;
  eventId: string;
  eventType: SyncEventType;
  conversationId?: string;
  entityId: string;
  actorId: string;
  targetAccountId?: string;
  createdAt: string;
  payload: {
    message?: Message;
    messageId?: string;
    conversationId?: string;
    isDeletedForEveryone?: boolean;
    deletedAt?: string;
    pinned?: boolean;
    pinnedBy?: string;
    pinnedAt?: string;
    reactions?: import('./message.ts').MessageReaction[];
    poll?: import('./message.ts').Poll;
  };
}

export interface SyncBatch {
  events: SyncEvent[];
  nextCursor: number;
  hasMore: boolean;
}