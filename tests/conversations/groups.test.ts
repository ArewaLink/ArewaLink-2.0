import { ConversationsService } from '../../apps/api/src/modules/conversations/conversations.service.ts';
import { MessagesService } from '../../apps/api/src/modules/messages/messages.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import {
  ConversationType,
  ConversationMemberRole,
} from '../../packages/shared-types/src/index.ts';

export async function testGroupConversationsFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const convService = new ConversationsService(store);
    const msgService = new MessagesService(store);

    const aminaId = 'a1111111-1111-4111-8111-111111111111'; // Amina (will be Owner)
    const abubakarId = 'a2222222-2222-4222-8222-222222222222'; // Abubakar
    const zainabId = 'a3333333-3333-4333-8333-333333333333'; // Zainab
    const fatimaId = 'a4444444-4444-4444-8444-444444444444'; // Fatima

    // 1. Group Creation Validation
    // Blank title should fail
    const blankRes = convService.createGroupConversation(aminaId, {
      title: '   ',
      memberUserIds: [abubakarId],
    });
    if (blankRes.success) {
      throw new Error('Group creation unexpectedly succeeded with whitespace-only title');
    }

    // Valid group creation
    const createRes = convService.createGroupConversation(aminaId, {
      title: 'Arewa Tech Innovators',
      description: 'Northern Nigeria tech builders collective',
      memberUserIds: [abubakarId, zainabId],
      settings: {
        onlyAdminsCanPost: false,
        onlyAdminsCanInvite: true,
        onlyAdminsCanEditInfo: true,
      },
    });

    if (!createRes.success || !createRes.conversation) {
      throw new Error(`Group creation failed: ${createRes.error}`);
    }

    const group = createRes.conversation;
    if (group.type !== ConversationType.GROUP) {
      throw new Error(`Expected GROUP conversation type, got ${group.type}`);
    }

    if (group.members.length !== 3) {
      throw new Error(`Expected 3 initial members, got ${group.members.length}`);
    }

    const aminaMember = group.members.find((m) => m.userId === aminaId);
    if (aminaMember?.role !== ConversationMemberRole.OWNER) {
      throw new Error(`Group creator expected role OWNER, got ${aminaMember?.role}`);
    }

    const abubakarMember = group.members.find((m) => m.userId === abubakarId);
    if (abubakarMember?.role !== ConversationMemberRole.MEMBER) {
      throw new Error(`Initial participant expected role MEMBER, got ${abubakarMember?.role}`);
    }

    // 2. Member Addition & Permission Enforcements
    // Since onlyAdminsCanInvite is true, Zainab (MEMBER) cannot add members
    const unauthAddRes = convService.addGroupMembers(group.id, zainabId, [fatimaId]);
    if (unauthAddRes.success) {
      throw new Error('Regular member was unexpectedly allowed to invite when onlyAdminsCanInvite is true');
    }

    // Amina (OWNER) adds Fatima
    const ownerAddRes = convService.addGroupMembers(group.id, aminaId, [fatimaId]);
    if (!ownerAddRes.success || !ownerAddRes.conversation) {
      throw new Error(`Owner failed to add member: ${ownerAddRes.error}`);
    }

    const fatimaMember = ownerAddRes.conversation.members.find((m) => m.userId === fatimaId);
    if (!fatimaMember || fatimaMember.status !== 'active') {
      throw new Error('Fatima was not found as active member after addition');
    }

    // Re-adding existing active member should fail
    const dupAddRes = convService.addGroupMembers(group.id, aminaId, [fatimaId]);
    if (dupAddRes.success) {
      throw new Error('Duplicate member addition was unexpectedly allowed');
    }

    // 3. Admin Promotion and Role Management
    // Non-owner (Zainab) cannot update roles
    const unauthRoleRes = convService.updateMemberRole(group.id, zainabId, abubakarId, ConversationMemberRole.ADMIN);
    if (unauthRoleRes.success) {
      throw new Error('Regular member was unexpectedly allowed to promote an admin');
    }

    // Owner promotes Abubakar to ADMIN
    const promoteRes = convService.updateMemberRole(group.id, aminaId, abubakarId, ConversationMemberRole.ADMIN);
    if (!promoteRes.success || !promoteRes.conversation) {
      throw new Error(`Owner failed to promote Abubakar to ADMIN: ${promoteRes.error}`);
    }

    const abubakarAdmin = promoteRes.conversation.members.find((m) => m.userId === abubakarId);
    if (abubakarAdmin?.role !== ConversationMemberRole.ADMIN) {
      throw new Error(`Expected Abubakar to have role ADMIN, got ${abubakarAdmin?.role}`);
    }

    // Abubakar (ADMIN) can now invite members because onlyAdminsCanInvite allows Admins
    // Let's test removing and re-adding Fatima
    // 4. Member Removal Controls
    // Zainab (MEMBER) cannot remove Fatima
    const unauthRemoveRes = convService.removeGroupMember(group.id, zainabId, fatimaId);
    if (unauthRemoveRes.success) {
      throw new Error('Regular member was unexpectedly allowed to remove another member');
    }

    // Abubakar (ADMIN) can remove Fatima (MEMBER)
    const adminRemoveRes = convService.removeGroupMember(group.id, abubakarId, fatimaId);
    if (!adminRemoveRes.success) {
      throw new Error(`Admin failed to remove regular member: ${adminRemoveRes.error}`);
    }

    // Abubakar (ADMIN) CANNOT remove Amina (OWNER)
    const adminRemoveOwnerRes = convService.removeGroupMember(group.id, abubakarId, aminaId);
    if (adminRemoveOwnerRes.success) {
      throw new Error('Admin was unexpectedly allowed to remove the group Owner');
    }

    // Abubakar (ADMIN) can re-add Fatima
    const adminReAddRes = convService.addGroupMembers(group.id, abubakarId, [fatimaId]);
    if (!adminReAddRes.success) {
      throw new Error(`Admin failed to re-add member: ${adminReAddRes.error}`);
    }

    // 5. Voluntary Member Departure & Sole-Owner Protection
    // Zainab leaves voluntarily
    const zainabLeaveRes = convService.leaveGroup(group.id, zainabId);
    if (!zainabLeaveRes.success) {
      throw new Error(`Zainab failed to leave group voluntarily: ${zainabLeaveRes.error}`);
    }

    // Amina (sole OWNER) attempts to leave without transferring ownership — MUST BE REJECTED
    const ownerLeaveBlocked = convService.leaveGroup(group.id, aminaId);
    if (ownerLeaveBlocked.success) {
      throw new Error('Sole owner was allowed to leave group without transferring ownership');
    }

    // 6. Ownership Transfer
    // Non-owner cannot transfer ownership
    const unauthTransferRes = convService.transferOwnership(group.id, abubakarId, zainabId);
    if (unauthTransferRes.success) {
      throw new Error('Non-owner was unexpectedly allowed to transfer group ownership');
    }

    // Amina transfers ownership to Abubakar
    const transferRes = convService.transferOwnership(group.id, aminaId, abubakarId);
    if (!transferRes.success || !transferRes.conversation) {
      throw new Error(`Failed to transfer ownership: ${transferRes.error}`);
    }

    const updatedAbubakar = transferRes.conversation.members.find((m) => m.userId === abubakarId);
    const updatedAmina = transferRes.conversation.members.find((m) => m.userId === aminaId);

    if (updatedAbubakar?.role !== ConversationMemberRole.OWNER) {
      throw new Error(`Expected Abubakar to be new OWNER, got ${updatedAbubakar?.role}`);
    }
    if (updatedAmina?.role !== ConversationMemberRole.ADMIN) {
      throw new Error(`Expected previous owner Amina to step down to ADMIN, got ${updatedAmina?.role}`);
    }

    // Now Amina (as ADMIN) CAN leave voluntarily
    const aminaLeaveRes = convService.leaveGroup(group.id, aminaId);
    if (!aminaLeaveRes.success) {
      throw new Error(`Former owner Amina failed to leave group after stepping down: ${aminaLeaveRes.error}`);
    }

    // 7. Group Settings & Permissions Update
    const updateSettingsRes = convService.updateGroupConversation(group.id, abubakarId, {
      title: 'Arewa Tech Collective (Updated)',
      description: 'Updated bio for the collective',
      settings: {
        onlyAdminsCanPost: true,
        onlyAdminsCanInvite: true,
        onlyAdminsCanEditInfo: true,
      },
    });

    if (!updateSettingsRes.success || !updateSettingsRes.conversation) {
      throw new Error(`Failed to update group settings: ${updateSettingsRes.error}`);
    }

    if (updateSettingsRes.conversation.title !== 'Arewa Tech Collective (Updated)') {
      throw new Error('Group title was not updated');
    }
    if (updateSettingsRes.conversation.settings.onlyAdminsCanPost !== true) {
      throw new Error('Group onlyAdminsCanPost setting was not updated to true');
    }

    // 8. Posting Restrictions Enforcement
    // Fatima is currently a MEMBER in the group. With onlyAdminsCanPost: true, sending should fail
    const memberSendRes = msgService.sendMessage(group.id, fatimaId, {
      content: 'Hello everyone!',
    });
    if (memberSendRes.success) {
      throw new Error('Regular member was unexpectedly allowed to send message when onlyAdminsCanPost is true');
    }

    // Abubakar (OWNER) sends message — should succeed
    const ownerSendRes = msgService.sendMessage(group.id, abubakarId, {
      content: 'Welcome to Arewa Tech Collective!',
    });
    if (!ownerSendRes.success || !ownerSendRes.message) {
      throw new Error(`Owner was prevented from sending message: ${ownerSendRes.error}`);
    }

    // 9. Disbanding Group Protection
    // Fatima (MEMBER) cannot disband
    const unauthDisbandRes = convService.disbandGroup(group.id, fatimaId);
    if (unauthDisbandRes.success) {
      throw new Error('Regular member was unexpectedly allowed to disband group');
    }

    // Abubakar (OWNER) disbands group
    const disbandRes = convService.disbandGroup(group.id, abubakarId);
    if (!disbandRes.success) {
      throw new Error(`Owner failed to disband group: ${disbandRes.error}`);
    }

    // After disbanding, conversation should not be accessible
    const postDisbandGet = convService.getConversationById(group.id, abubakarId);
    if (postDisbandGet.success) {
      throw new Error('Disbanded group was still accessible via getConversationById');
    }

    return {
      name: 'Step 09: Group Conversations, Member Management, Admin Roles & Permissions Verification',
      passed: true,
    };
  } catch (err: any) {
    return {
      name: 'Step 09: Group Conversations, Member Management, Admin Roles & Permissions Verification',
      passed: false,
      error: err.message,
    };
  }
}
