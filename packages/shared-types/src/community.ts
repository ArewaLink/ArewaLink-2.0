export type CommunityVisibility = 'public' | 'private';
export type CommunityStatus = 'active' | 'deleted';
export type CommunityMembershipState = 'active' | 'left' | 'removed';
export type CommunityGroupState = 'active' | 'removed';

export interface Community {
    id: string;
    slug: string;
    ownerId: string;
    name: string;
    description?: string;
    avatarUrl?: string;
    visibility: CommunityVisibility;
    status: CommunityStatus;
    createdAt: string;
    updatedAt: string;
    memberCount: number;
    groupCount: number;
    isMember?: boolean;
}

export interface CommunityMember {
    communityId: string;
    accountId: string;
    state: CommunityMembershipState;
    joinedAt: string;
    updatedAt: string;
}

export interface CommunityGroup {
    communityId: string;
    conversationId: string;
    state: CommunityGroupState;
    createdAt: string;
    updatedAt: string;
}

export interface CreateCommunityDTO {
    slug: string;
    name: string;
    description?: string;
    avatarUrl?: string;
    visibility?: CommunityVisibility;
}

export interface UpdateCommunityDTO {
    name?: string;
    description?: string;
    avatarUrl?: string;
    visibility?: CommunityVisibility;
}

export interface CommunityListQuery {
    query?: string;
    limit?: number;
    offset?: number;
}
