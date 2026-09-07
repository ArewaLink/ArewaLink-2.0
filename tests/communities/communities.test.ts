import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CommunitiesService } from '../../apps/api/src/modules/communities/communities.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { ConversationsService } from '../../apps/api/src/modules/conversations/conversations.service.ts';
import { ConversationMemberRole } from '../../packages/shared-types/src/index.ts';

export async function testCommunitiesFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
    const name = 'Step 17: Communities & Federated Groups';
    try {
        const store = AuthStore.getInstance(); store.resetForTesting();
        const realtime = new RealtimeService(store); realtime.resetForTesting();
        const service = new CommunitiesService(undefined, realtime);
        const ownerId = 'a1111111-1111-4111-8111-111111111111';
        const memberId = 'a2222222-2222-4222-8222-222222222222';
        const outsiderId = 'a3333333-3333-4333-8333-333333333333';
        const created = await service.create(ownerId, { slug: 'arewa-founders', name: 'Arewa Founders', visibility: 'public' });
        if (!created.success || !created.community) throw new Error('Owner could not create community');
        const communityId = created.community.id;
        if (created.community.ownerId !== ownerId || !created.community.isMember) throw new Error('Owner was not established as member');
        const discovered = await service.list(memberId, { query: 'founders' });
        if (!discovered.communities.some((community: any) => community.id === communityId)) throw new Error('Public community discovery failed');
        const joined = await service.addMember(communityId, ownerId, memberId);
        if (!joined.success) throw new Error('Owner could not add community member');
        const members = await service.members(communityId, memberId);
        if (!members.success || !members.members?.some((m: any) => m.accountId === memberId)) throw new Error('Member list failed');
        const privateCreated = await service.create(ownerId, { slug: 'private-founders', name: 'Private Founders', visibility: 'private' });
        if (!privateCreated.community) throw new Error('Private community creation failed');
        const privateRead = await service.get(privateCreated.community.id, outsiderId);
        if (privateRead.success) throw new Error('Private community leaked to outsider');
        const group = new ConversationsService(store).createGroupConversation(ownerId, { title: 'Federated Group', memberUserIds: [], settings: {} });
        if (!group.conversation) throw new Error('Could not create group fixture');
        const association = await service.addGroup(communityId, ownerId, group.conversation.id);
        if (!association.success) throw new Error('Owner could not associate group');
        if (store.isConversationMember(group.conversation.id, memberId)) throw new Error('Community membership granted group membership');
        const outsiderAssociation = await service.addGroup(communityId, outsiderId, group.conversation.id);
        if (outsiderAssociation.success) throw new Error('Non-owner associated group');
        return { name, passed: true };
    } catch (error: any) { return { name, passed: false, error: error?.message || String(error) }; }
}
