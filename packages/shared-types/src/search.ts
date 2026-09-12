import { ConversationType, MessageType } from './enums.ts';
import { ConversationSummaryItem } from './conversation.ts';
import { DiscoverableUser } from './relationship.ts';
import { BroadcastChannel } from './channel.ts';
import { Community } from './community.ts';

export type GlobalSearchScope = 'all' | 'users' | 'conversations' | 'messages' | 'groups' | 'channels' | 'communities';
export type SearchEntityType = 'user' | 'conversation' | 'group' | 'message' | 'channel' | 'community';
export type RecommendationType = 'people' | 'communities' | 'channels' | 'all';
export type SearchReasonCode =
    | 'exact_match'
    | 'prefix_match'
    | 'text_relevance'
    | 'entity_type_relevance'
    | 'profile_completeness'
    | 'recent_activity'
    | 'mutual_connection'
    | 'community_relevance'
    | 'popular'
    | 'fresh'
    | 'personalized';

export interface SearchExplanation {
    code: SearchReasonCode;
    label: string;
}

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
    explanation?: SearchExplanation[];
}

export interface SearchConversationResult {
    kind: 'conversation' | 'group';
    conversation: ConversationSummaryItem;
    score: number;
    explanation?: SearchExplanation[];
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
    explanation?: SearchExplanation[];
}

export interface SearchChannelResult {
    kind: 'channel';
    channel: BroadcastChannel;
    score: number;
    explanation?: SearchExplanation[];
}

export interface SearchCommunityResult {
    kind: 'community';
    community: Community;
    score: number;
    explanation?: SearchExplanation[];
}

export type GlobalSearchResult = SearchUserResult | SearchConversationResult | SearchMessageResult | SearchChannelResult | SearchCommunityResult;

export interface GlobalSearchResponse {
    results: GlobalSearchResult[];
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
}

export interface RecommendationRequest {
    type?: RecommendationType;
    query?: string;
    limit?: number;
    offset?: number;
}

export interface RecommendationCandidate {
    id: string;
    entityType: SearchEntityType;
    title: string;
    subtitle?: string;
    score: number;
    explanation: SearchExplanation[];
    metadata?: Record<string, unknown>;
}

export interface RecommendationResponse {
    results: RecommendationCandidate[];
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
}
