import { Poll, MessageMention } from '../../../../../packages/shared-types/src/index.ts';

export interface InteractiveMessageRepository {
  persistPoll(poll: Poll, mentions?: MessageMention[]): Promise<void>;
  persistVote(pollId: string, accountId: string, optionIds: string[]): Promise<void>;
}

export class InMemoryInteractiveMessageRepository implements InteractiveMessageRepository {
  async persistPoll(): Promise<void> {}
  async persistVote(): Promise<void> {}
}
