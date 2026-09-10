export type CreatorStatus = 'active' | 'paused' | 'suspended' | 'archived';
export type CreatorVerificationState = 'unverified' | 'pending' | 'verified' | 'rejected';
export type ChannelStatus = 'draft' | 'active' | 'paused' | 'archived';
export type ChannelVisibility = 'public' | 'private';
export type ChannelMembershipStatus = 'active' | 'pending' | 'muted' | 'banned' | 'left';
export type ChannelRole = 'owner' | 'admin' | 'moderator' | 'member';
export type ChannelPostType = 'text' | 'image' | 'video' | 'link';
export type ChannelPostStatus = 'draft' | 'published' | 'hidden' | 'deleted';
export type ChannelEventType = 'creator_created' | 'creator_status_changed' | 'channel_created' | 'channel_activated' | 'channel_paused' | 'channel_archived' | 'member_joined' | 'member_left' | 'member_banned' | 'member_role_changed' | 'post_created' | 'post_published' | 'post_hidden';

export interface DiscoveryMetadata { category?: string; language?: string[]; region?: string[]; tags?: string[]; }
export interface GrowthConfiguration { allowNewMembers: boolean; requireApproval: boolean; allowMemberPosts: boolean; allowMemberInvites: boolean; }
export interface ModerationConfiguration { requirePostApproval: boolean; allowComments: boolean; allowMediaPosts: boolean; }
export interface CreatorProfile { id: string; userId: string; displayName: string; handle: string; bio?: string; avatarUrl?: string; coverUrl?: string; category?: string; status: CreatorStatus; verificationState: CreatorVerificationState; discoveryEnabled: boolean; discoveryMetadata: DiscoveryMetadata; createdAt: string; updatedAt: string; }
export interface Channel { id: string; ownerUserId: string; creatorProfileId?: string; name: string; handle?: string; description?: string; avatarUrl?: string; coverUrl?: string; category?: string; status: ChannelStatus; visibility: ChannelVisibility; discoveryEnabled: boolean; memberCount: number; growthConfiguration: GrowthConfiguration; moderationConfiguration: ModerationConfiguration; discoveryMetadata: DiscoveryMetadata; createdAt: string; updatedAt: string; }
export interface ChannelMembership { id: string; channelId: string; userId: string; role: ChannelRole; status: ChannelMembershipStatus; joinedAt: string; updatedAt: string; }
export interface ChannelPost { id: string; channelId: string; authorUserId: string; contentType: ChannelPostType; textContent?: string; mediaUrl?: string; status: ChannelPostStatus; createdAt: string; updatedAt: string; }
export interface CreatorChannelEvent { id: string; channelId?: string; creatorProfileId?: string; eventType: ChannelEventType; actorUserId?: string; targetUserId?: string; previousState?: string; newState?: string; idempotencyKey: string; metadata: Record<string, unknown>; occurredAt: string; }
export interface CreateCreatorRequest { userId: string; displayName: string; handle: string; bio?: string; category?: string; discoveryEnabled?: boolean; discoveryMetadata?: DiscoveryMetadata; }
export interface CreateChannelRequest { ownerUserId: string; creatorProfileId?: string; name: string; handle?: string; description?: string; category?: string; visibility?: ChannelVisibility; discoveryEnabled?: boolean; growthConfiguration?: Partial<GrowthConfiguration>; moderationConfiguration?: Partial<ModerationConfiguration>; discoveryMetadata?: DiscoveryMetadata; }
export interface CreateMembershipRequest { actorUserId: string; channelId: string; userId: string; idempotencyKey: string; }
export interface CreatePostRequest { actorUserId: string; channelId: string; contentType: ChannelPostType; textContent?: string; mediaUrl?: string; }
