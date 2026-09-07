import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CommunitiesService } from '../../apps/api/src/modules/communities/communities.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';

export async function testCommunityGovernance(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 18: Community Roles & Governance';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const realtime = new RealtimeService(store);
    realtime.resetForTesting();
    const service = new CommunitiesService(undefined, realtime);

    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const adminId = 'a2222222-2222-4222-8222-222222222222';
    const modId = 'a3333333-3333-4333-8333-333333333333';
    const memberId = 'a4444444-4444-4444-8444-444444444444';
    const outsiderId = 'a5555555-5555-4555-8555-555555555555';

    const created = await service.create(ownerId, { slug: 'governed-tribe', name: 'Governed Tribe', visibility: 'public' });
    if (!created.success || !created.community) throw new Error('Owner could not create community');
    const communityId = created.community.id;

    await service.addMember(communityId, ownerId, adminId);
    await service.addMember(communityId, ownerId, modId);
    await service.addMember(communityId, ownerId, memberId);

    const adminAssign = await service.assignMemberRole(communityId, ownerId, adminId, 'admin');
    if (!adminAssign.success) throw new Error('Owner could not assign admin');
    const moderatorAssign = await service.assignMemberRole(communityId, ownerId, modId, 'moderator');
    if (!moderatorAssign.success) throw new Error('Owner could not assign moderator');

    const adminModeration = await service.moderateMember(communityId, adminId, memberId, 'mute', 'spam');
    if (!adminModeration.success) throw new Error('Admin moderation failed');
    const afterMute = await service.members(communityId, ownerId);
    if (!afterMute.success || !afterMute.members?.some((member: any) => member.accountId === memberId && member.moderationState === 'muted')) {
      throw new Error('Member mute state not persisted');
    }

    const memberModeration = await service.moderateMember(communityId, memberId, modId, 'mute', 'self');
    if (memberModeration.success) throw new Error('Member should not be allowed to moderate');

    const moderatorSelf = await service.assignMemberRole(communityId, modId, modId, 'admin');
    if (moderatorSelf.success) throw new Error('Moderator self-promotion succeeded');

    const ownerRemoval = await service.moderateMember(communityId, modId, ownerId, 'remove', 'owner');
    if (ownerRemoval.success) throw new Error('Owner removal should be blocked');

    const crossCommunity = await service.create(ownerId, { slug: 'other-community', name: 'Other Community', visibility: 'public' });
    if (!crossCommunity.success || !crossCommunity.community) throw new Error('Could not create second community');
    const outsiderModeration = await service.moderateMember(crossCommunity.community.id, adminId, memberId, 'suspend', 'cross');
    if (outsiderModeration.success) throw new Error('Cross-community moderation should fail');

    const audit = await service.moderationHistory(communityId, ownerId);
    if (!audit.success || !audit.records?.length) throw new Error('Moderation audit not recorded');
    const removed = await service.moderateMember(communityId, adminId, memberId, 'remove', 'policy violation');
    if (!removed.success) throw new Error('Admin could not remove member');
    const auditAfterRemoval = await service.moderationHistory(communityId, ownerId);
    if (!auditAfterRemoval.success || !auditAfterRemoval.records?.some((record: any) => record.targetAccountId === memberId && record.action === 'remove')) {
      throw new Error('Audit trail did not persist member removal');
    }

    const reinstated = await service.moderateMember(communityId, ownerId, memberId, 'reinstate', 'appeal');
    if (!reinstated.success) throw new Error('Owner could not reinstate member');

    const memberNoAccess = await service.moderateMember(communityId, outsiderId, adminId, 'mute', 'noop');
    if (memberNoAccess.success) throw new Error('Non-member moderation should fail');

    const memberList = await service.members(communityId, ownerId);
    if (!memberList.success || !memberList.members?.some((member: any) => member.accountId === modId && member.role === 'moderator')) {
      throw new Error('Role assignment not visible');
    }

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}
