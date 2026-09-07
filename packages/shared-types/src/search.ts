import { ConversationType, MessageType } from './enums.ts';
import { ConversationSummaryItem } from './conversation.ts';
import { DiscoverableUser } from './relationship.ts';
import { BroadcastChannel } from './channel.ts';

export type GlobalSearchScope = 'all' | 'users' | 'conversations' | 'messages' | 'groups' | 'channels';

export interface GlobalSearchQuery {
    query: string;
    scope?: GlobalSearchScope;
    limit?: number;
    offset?: number;
}

export interface SearchUserResult {
    kind: 'user';
    user: DiscoverableUser;
    score: number;
}

export interface SearchConversationResult {
    kind: 'conversation' | 'group';
    conversation: ConversationSummaryItem;
    score: number;
}

export interface SearchMessageResult {
    kind: 'message';
    message: {
        id: string;
        conversationId: string;
        senderId: string;
        senderHandle?: string;
        content: string;
        type: MessageType;
        createdAt: string;
    };
    conversation: {
        id: string;
        type: ConversationType;
        title: string;
    };
    score: number;
}

export interface SearchChannelResult {
    kind: 'channel';
    channel: BroadcastChannel;
    score: number;
}

export type GlobalSearchResult = SearchUserResult | SearchConversationResult | SearchMessageResult | SearchChannelResult;

export interface GlobalSearchResponse {
    results: GlobalSearchResult[];
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
}
