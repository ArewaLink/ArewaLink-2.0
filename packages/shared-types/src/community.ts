export type CommunityVisibility = 'public' | 'private';
export type CommunityStatus = 'active' | 'deleted';
export type CommunityMembershipState = 'active' | 'left' | 'removed';
export type CommunityGroupState = 'active' | 'removed';
export type CommunityRole = 'owner' | 'admin' | 'moderator' | 'member';
export type CommunityModerationState = 'active' | 'muted' | 'suspended' | 'removed';
export type CommunityModerationAction = 'mute' | 'unmute' | 'suspend' | 'unsuspend' | 'remove' | 'reinstate';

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
    role: CommunityRole;
    state: CommunityMembershipState;
    moderationState: CommunityModerationState;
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

export interface CommunityGovernanceConfig {
    communityId: string;
    whoMayModerate: 'owner' | 'owner_admin' | 'owner_admin_moderator';
    moderatorsMayRemoveMembers: boolean;
    adminsMayManageModerators: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface CommunityModerationRecord {
    id: string;
    communityId: string;
    actorAccountId: string;
    targetAccountId: string;
    action: CommunityModerationAction;
    reason?: string;
    previousState: CommunityModerationState;
    resultingState: CommunityModerationState;
    createdAt: string;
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

export interface ChangeCommunityMemberRoleDTO {
    role: CommunityRole;
}

export interface ModerateCommunityMemberDTO {
    action: CommunityModerationAction;
    reason?: string;
}

export interface CommunityGovernanceSettingsDTO {
    whoMayModerate?: 'owner' | 'owner_admin' | 'owner_admin_moderator';
    moderatorsMayRemoveMembers?: boolean;
    adminsMayManageModerators?: boolean;
}
