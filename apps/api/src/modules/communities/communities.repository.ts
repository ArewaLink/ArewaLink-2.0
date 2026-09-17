import { AuthStore } from '../auth/auth.store.ts';
import { CommunityListQuery, CommunityGovernanceSettingsDTO, CommunityModerationAction, CommunityRole, CreateCommunityDTO, UpdateCommunityDTO } from '../../../../../packages/shared-types/src/index.ts';

export interface CommunityRepository {
    create(ownerId: string, dto: CreateCommunityDTO): Promise<any>;
    get(id: string, viewerId?: string): Promise<any>;
    list(viewerId: string, query?: CommunityListQuery): Promise<any>;
    update(id: string, ownerId: string, dto: UpdateCommunityDTO): Promise<any>;
    addMember(id: string, actorId: string, accountId: string): Promise<any>;
    removeMember(id: string, actorId: string, accountId: string): Promise<any>;
    membership(id: string, accountId: string): Promise<any>;
    members(id: string, viewerId: string): Promise<any>;
    assignMemberRole(id: string, actorId: string, accountId: string, role: CommunityRole): Promise<any>;
    removeMemberRole(id: string, actorId: string, accountId: string): Promise<any>;
    moderateMember(id: string, actorId: string, accountId: string, action: CommunityModerationAction, reason?: string): Promise<any>;
    governanceConfig(id: string, viewerId: string): Promise<any>;
    moderationHistory(id: string, viewerId: string): Promise<any>;
    addGroup(id: string, actorId: string, conversationId: string): Promise<any>;
    removeGroup(id: string, actorId: string, conversationId: string): Promise<any>;
    groups(id: string, viewerId: string): Promise<any>;
}

export class InMemoryCommunityRepository implements CommunityRepository {
    constructor(private store: AuthStore = AuthStore.getInstance()) { }
    async create(ownerId: string, dto: CreateCommunityDTO) { return this.store.createCommunity(ownerId, dto); }
    async get(id: string, viewerId?: string) { return this.store.getCommunity(id, viewerId); }
    async list(viewerId: string, query?: CommunityListQuery) { return this.store.listCommunities(viewerId, query); }
    async update(id: string, ownerId: string, dto: UpdateCommunityDTO) {
        const community = this.store.getCommunity(id, ownerId);
        if (!community.success || !community.community) return { success: false, error: community.error || 'Community not found', statusCode: community.statusCode || 404 };
        if (community.community.ownerId !== ownerId) return { success: false, error: 'Only the community owner may update it', statusCode: 403 };
        const updated = { ...community.community, ...dto, updatedAt: new Date().toISOString() };
        return { success: true, community: updated, statusCode: 200 };
    }
    async addMember(id: string, actorId: string, accountId: string) { return this.store.addCommunityMember(id, actorId, accountId); }
    async removeMember(id: string, actorId: string, accountId: string) { return this.store.removeCommunityMember(id, actorId, accountId); }
    async membership(id: string, accountId: string) { return this.store.getCommunityMembership(id, accountId); }
    async members(id: string, viewerId: string) { return this.store.listCommunityMembers(id, viewerId); }
    async assignMemberRole(id: string, actorId: string, accountId: string, role: CommunityRole) { return this.store.assignCommunityMemberRole(id, actorId, accountId, role); }
    async removeMemberRole(id: string, actorId: string, accountId: string) { return this.store.removeCommunityMemberRole(id, actorId, accountId); }
    async moderateMember(id: string, actorId: string, accountId: string, action: CommunityModerationAction, reason?: string) { return this.store.moderateCommunityMember(id, actorId, accountId, action, reason); }
    async governanceConfig(id: string, viewerId: string) { return this.store.getCommunityGovernanceConfig(id, viewerId); }
    async moderationHistory(id: string, viewerId: string) { return this.store.getCommunityModerationHistory(id, viewerId); }
    async addGroup(id: string, actorId: string, conversationId: string) { return this.store.associateCommunityGroup(id, actorId, conversationId); }
    async removeGroup(id: string, actorId: string, conversationId: string) { return this.store.removeCommunityGroup(id, actorId, conversationId); }
    async groups(id: string, viewerId: string) { return this.store.listCommunityGroups(id, viewerId); }
}
