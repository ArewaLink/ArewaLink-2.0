import { Poll, MessageMention, SavedMessage, Message, DisappearingMessageDuration, SyncEvent } from '../../../../../packages/shared-types/src/index.ts';

export interface InteractiveMessageRepository {
  persistPoll(poll: Poll, mentions?: MessageMention[]): Promise<void>;
  persistVote(pollId: string, accountId: string, optionIds: string[]): Promise<void>;
  persistPin(conversationId: string, messageId: string, accountId: string, pinnedAt?: string): Promise<void>;
  removePin(conversationId: string, messageId: string): Promise<void>;
  persistSavedMessage(saved: SavedMessage): Promise<void>;
  removeSavedMessage(accountId: string, messageId: string): Promise<void>;
  persistEdit(message: Message): Promise<void>;
  persistDeletion(message: Message): Promise<void>;
  persistDisappearingPolicy(conversationId: string, duration: DisappearingMessageDuration, accountId: string, configuredAt: string): Promise<void>;
  persistMessageExpiry(messageId: string, expiresAt: string): Promise<void>;
  persistSyncEvent(event: SyncEvent): Promise<void>;
}

export class InMemoryInteractiveMessageRepository implements InteractiveMessageRepository {
  async persistPoll(): Promise<void> {}
  async persistVote(): Promise<void> {}
  async persistPin(): Promise<void> {}
  async removePin(): Promise<void> {}
  async persistSavedMessage(): Promise<void> {}
  async removeSavedMessage(): Promise<void> {}
  async persistEdit(): Promise<void> {}
  async persistDeletion(): Promise<void> {}
  async persistDisappearingPolicy(): Promise<void> {}
  async persistMessageExpiry(): Promise<void> {}
  async persistSyncEvent(): Promise<void> {}
}
