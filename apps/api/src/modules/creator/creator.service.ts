import { AuthStore } from '../auth/auth.store.ts';
import { Channel, ChannelMembership, ChannelPost, ChannelPostStatus, ChannelPostType, ChannelRole, ChannelStatus, ChannelVisibility, CreateChannelRequest, CreateCreatorRequest, CreatorProfile, CreatorStatus, DiscoveryMetadata, GrowthConfiguration, ModerationConfiguration } from '../../../../../packages/shared-types/src/creator.ts';
import { CreatorRepository, PostgresCreatorRepository } from './creator.repository.ts';

const creatorTransitions: Record<CreatorStatus, CreatorStatus[]> = { active: ['active','paused','suspended','archived'], paused: ['paused','active','suspended','archived'], suspended: ['suspended','active','archived'], archived: ['archived'] };
const channelTransitions: Record<ChannelStatus, ChannelStatus[]> = { draft: ['draft','active','archived'], active: ['active','paused','archived'], paused: ['paused','active','archived'], archived: ['archived'] };
const roleRank: Record<ChannelRole, number> = { member: 1, moderator: 2, admin: 3, owner: 4 };

export class CreatorService {
  constructor(private store: AuthStore = AuthStore.getInstance(), private repository: CreatorRepository = new PostgresCreatorRepository()) {}

  async createCreator(request: CreateCreatorRequest): Promise<CreatorProfile> { this.assert(request.userId); if (!request.displayName.trim() || !/^[a-z0-9_]{3,40}$/.test(request.handle)) throw new Error('INVALID_CREATOR'); return this.repository.createCreator({ ...request, handle: request.handle.toLowerCase() }); }
  async getCreator(userId: string): Promise<CreatorProfile | undefined> { this.assert(userId); return this.repository.getCreator(userId); }
  async transitionCreator(userId: string, status: CreatorStatus): Promise<CreatorProfile> { this.assert(userId); const current = await this.repository.getCreator(userId); if (!current) throw new Error('CREATOR_NOT_FOUND'); if (!creatorTransitions[current.status].includes(status)) throw new Error('INVALID_CREATOR_TRANSITION'); return this.repository.transitionCreator(userId,status); }

  async createChannel(request: CreateChannelRequest): Promise<Channel> { this.assert(request.ownerUserId); if (!request.name.trim() || request.name.length > 120) throw new Error('INVALID_CHANNEL'); if (request.handle && !/^[a-z0-9_]{3,40}$/.test(request.handle)) throw new Error('INVALID_CHANNEL_HANDLE'); return this.repository.createChannel({ ...request, handle: request.handle?.toLowerCase() }); }
  async getChannel(channelId: string, viewerId?: string): Promise<Channel> { if (viewerId) this.assert(viewerId); const channel = await this.repository.getChannel(channelId, viewerId); if (!channel) throw new Error('CHANNEL_NOT_FOUND'); return channel; }
  async discoverChannels(filters?: { category?: string; region?: string; language?: string }): Promise<Channel[]> { return this.repository.discoverChannels(filters); }
  async transitionChannel(ownerUserId: string, channelId: string, status: ChannelStatus, idempotencyKey: string): Promise<{ channel: Channel; event: any }> { this.assert(ownerUserId); if (!idempotencyKey.trim()) throw new Error('INVALID_IDEMPOTENCY_KEY'); const current = await this.getChannel(channelId, ownerUserId); if (!channelTransitions[current.status].includes(status)) throw new Error('INVALID_CHANNEL_TRANSITION'); return this.repository.transitionChannel(ownerUserId,channelId,status,idempotencyKey); }

  async joinChannel(actorUserId: string, channelId: string, idempotencyKey: string): Promise<{ membership: ChannelMembership; event: any }> { this.assert(actorUserId); if (!idempotencyKey.trim()) throw new Error('INVALID_IDEMPOTENCY_KEY'); const channel = await this.repository.getChannel(channelId, actorUserId); if (!channel) throw new Error('CHANNEL_NOT_FOUND'); const status = channel.growthConfiguration.requireApproval ? 'pending' : 'active'; return this.repository.changeMembership({ actorUserId, channelId, userId: actorUserId, status, idempotencyKey }); }
  async leaveChannel(actorUserId: string, channelId: string, idempotencyKey: string): Promise<{ membership: ChannelMembership; event: any }> { this.assert(actorUserId); return this.repository.changeMembership({ actorUserId,channelId,userId: actorUserId,status:'left',idempotencyKey }); }
  async banMember(actorUserId: string, channelId: string, userId: string, idempotencyKey: string): Promise<{ membership: ChannelMembership; event: any }> { this.assert(actorUserId); return this.repository.changeMembership({ actorUserId,channelId,userId,status:'banned',idempotencyKey }); }
  async changeRole(ownerUserId: string, channelId: string, userId: string, role: ChannelRole, idempotencyKey: string): Promise<{ membership: ChannelMembership; event: any }> { this.assert(ownerUserId); if (!roleRank[role]) throw new Error('INVALID_CHANNEL_ROLE'); return this.repository.changeRole(ownerUserId,channelId,userId,role,idempotencyKey); }

  async createPost(request: { actorUserId: string; channelId: string; contentType: ChannelPostType; textContent?: string; mediaUrl?: string }): Promise<ChannelPost> { this.assert(request.actorUserId); if (request.contentType === 'text' && !request.textContent?.trim()) throw new Error('INVALID_POST'); return this.repository.createPost(request); }
  async transitionPost(actorUserId: string, postId: string, status: ChannelPostStatus): Promise<ChannelPost> { this.assert(actorUserId); return this.repository.transitionPost(actorUserId,postId,status); }
  async listEvents(channelId: string) { return this.repository.listEvents(channelId); }
  private assert(userId: string): void { if (!this.store.findAccountById(userId)) throw new Error('CREATOR_ACCESS_DENIED'); }
}
