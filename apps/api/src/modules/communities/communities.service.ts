import { RealtimeService } from '../realtime/realtime.service.ts';
import { CommunityListQuery, CommunityModerationAction, CommunityRole, CreateCommunityDTO, UpdateCommunityDTO } from '../../../../../packages/shared-types/src/index.ts';
import { CommunityRepository, InMemoryCommunityRepository } from './communities.repository.ts';

export class CommunitiesService {
    constructor(private repository: CommunityRepository = new InMemoryCommunityRepository(), private realtime: RealtimeService = RealtimeService.getInstance()) { }
    async create(ownerId: string, dto: CreateCommunityDTO) { const result = await this.repository.create(ownerId, dto); if (result.success) this.realtime.emit('community:created', { community: result.community }); return result; }
    async get(id: string, viewerId: string) { return this.repository.get(id, viewerId); }
    async list(viewerId: string, query?: CommunityListQuery) { return this.repository.list(viewerId, query); }
    async update(id: string, ownerId: string, dto: UpdateCommunityDTO) { const result = await this.repository.update(id, ownerId, dto); if (result.success) this.realtime.emit('community:updated', { community: result.community }); return result; }
    async addMember(id: string, actorId: string, accountId: string) { const result = await this.repository.addMember(id, actorId, accountId); if (result.success) this.realtime.emit('community:member_added', { communityId: id, member: result.member }); return result; }
    async removeMember(id: string, actorId: string, accountId: string) { const result = await this.repository.removeMember(id, actorId, accountId); if (result.success) this.realtime.emit('community:member_removed', { communityId: id, accountId }); return result; }
    async membership(id: string, accountId: string) { return this.repository.membership(id, accountId); }
    async members(id: string, viewerId: string) { return this.repository.members(id, viewerId); }
    async assignMemberRole(id: string, actorId: string, accountId: string, role: CommunityRole) {
        const result = await this.repository.assignMemberRole(id, actorId, accountId, role);
        if (result.success) this.realtime.emit('community:member_role_changed', { communityId: id, accountId, role: result.member?.role || role });
        return result;
    }
    async removeMemberRole(id: string, actorId: string, accountId: string) {
        const result = await this.repository.removeMemberRole(id, actorId, accountId);
        if (result.success) this.realtime.emit('community:member_role_removed', { communityId: id, accountId, role: result.role });
        return result;
    }
    async moderateMember(id: string, actorId: string, accountId: string, action: CommunityModerationAction, reason?: string) {
        const result = await this.repository.moderateMember(id, actorId, accountId, action, reason);
        if (result.success) this.realtime.emit('community:member_moderated', { communityId: id, accountId, action, reason, record: result.record, member: result.member });
        return result;
    }
    async governanceConfig(id: string, viewerId: string) { return this.repository.governanceConfig(id, viewerId); }
    async moderationHistory(id: string, viewerId: string) { return this.repository.moderationHistory(id, viewerId); }
    async addGroup(id: string, actorId: string, conversationId: string) { const result = await this.repository.addGroup(id, actorId, conversationId); if (result.success) this.realtime.emit('community:group_added', { communityId: id, group: result.group }); return result; }
    async removeGroup(id: string, actorId: string, conversationId: string) { const result = await this.repository.removeGroup(id, actorId, conversationId); if (result.success) this.realtime.emit('community:group_removed', { communityId: id, conversationId }); return result; }
    async groups(id: string, viewerId: string) { return this.repository.groups(id, viewerId); }
}
