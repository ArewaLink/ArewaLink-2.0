import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CallsService } from '../../apps/api/src/modules/calls/calls.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { CallType, DevicePlatform, UserRole } from '../../packages/shared-types/src/index.ts';

export async function testVoiceRooms(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 20: Voice rooms, group participants, authority and realtime';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const realtime = RealtimeService.getInstance();
    realtime.resetForTesting();
    const calls = new CallsService(store, realtime);

    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const moderatorId = 'a2222222-2222-4222-8222-222222222222';
    const participantId = 'a3333333-3333-4333-8333-333333333333';
    const removableId = 'a4444444-4444-4444-8444-444444444444';
    const blockedId = 'a5555555-5555-4555-8555-555555555555';
    const unknownId = 'a9999999-9999-4999-8999-999999999999';

    const group = store.createGroupConversation(ownerId, { title: 'Voice Room Test Group', memberUserIds: [moderatorId, participantId, removableId, blockedId] });
    if (!group.conversation) throw new Error('Group fixture failed');
    const created = calls.createVoiceRoom(ownerId, { conversationId: group.conversation.id, type: 'video', title: 'Community room' });
    if (!created.success || !created.room || created.room.status !== 'created') throw new Error('Authorized room creation failed');

    if (calls.joinVoiceRoom(unknownId, created.room.id, { deviceId: 'unknown-device' }).success) throw new Error('Unauthorized account joined room');
    const ownerFirst = calls.joinVoiceRoom(ownerId, created.room.id, { deviceId: 'owner-a', sessionId: 'owner-session-a' });
    const ownerDuplicate = calls.joinVoiceRoom(ownerId, created.room.id, { deviceId: 'owner-a', sessionId: 'owner-session-a' });
    calls.joinVoiceRoom(ownerId, created.room.id, { deviceId: 'owner-b', sessionId: 'owner-session-b' });
    const moderatorJoin = calls.joinVoiceRoom(moderatorId, created.room.id, { deviceId: 'moderator-a', sessionId: 'moderator-session' });
    if (!ownerFirst.success || !moderatorJoin.success || ownerDuplicate.statusCode !== 200) throw new Error('Join or idempotent duplicate join failed');

    const roomAfterJoins = calls.getVoiceRoom(created.room.id, ownerId);
    if (!roomAfterJoins.room || roomAfterJoins.room.status !== 'active' || roomAfterJoins.room.participants.length !== 2) throw new Error('Room state was not authoritative after joins');
    calls.leaveVoiceRoom(ownerId, created.room.id, 'owner-a');
    const multiDeviceState = calls.getVoiceRoom(created.room.id, ownerId);
    if (multiDeviceState.room?.participants.find((item) => item.userId === ownerId)?.state !== 'active') throw new Error('One device disconnect incorrectly removed the account');
    calls.leaveVoiceRoom(ownerId, created.room.id, 'owner-b');
    if (calls.joinVoiceRoom(ownerId, created.room.id, { deviceId: 'owner-reconnected', sessionId: 'owner-session-reconnected' }).success !== true) throw new Error('Valid reconnect was rejected');

    const ownerSession = `session-${Date.now()}-owner`;
    const moderatorSession = `session-${Date.now()}-moderator`;
    const now = new Date().toISOString();
    for (const [userId, sessionId, deviceId] of [[ownerId, ownerSession, 'socket-owner'], [moderatorId, moderatorSession, 'socket-moderator']] as const) {
      store.createSession({ id: sessionId, userId, deviceId, deviceName: 'Step 20 test device', platform: DevicePlatform.WEB, ipAddress: '127.0.0.1', refreshTokenHash: `hash-${sessionId}`, isRevoked: false, isActive: true, lastActiveAt: now, createdAt: now, expiresAt: new Date(Date.now() + 3600000).toISOString() });
    }
    const ownerToken = CryptoService.generateToken({ sub: ownerId, sessionId: ownerSession, role: UserRole.USER, deviceId: 'socket-owner', tokenType: 'access' });
    const moderatorToken = CryptoService.generateToken({ sub: moderatorId, sessionId: moderatorSession, role: UserRole.ADMIN, deviceId: 'socket-moderator', tokenType: 'access' });
    realtime.handleConnection('socket-owner', `Bearer ${ownerToken}`);
    realtime.handleConnection('socket-moderator', `Bearer ${moderatorToken}`);
    if (!realtime.subscribeToVoiceRoom('socket-owner', created.room.id).success || !realtime.subscribeToVoiceRoom('socket-moderator', created.room.id).success) throw new Error('Authorized room subscription failed');
    let authorizedEvent = false;
    realtime.on('socket:socket-moderator:voice-room:participant_joined', () => { authorizedEvent = true; });
    if (!calls.joinVoiceRoom(participantId, created.room.id, { deviceId: 'participant-a' }).success || !authorizedEvent) throw new Error('Authorized realtime participant event failed');

    if (calls.muteVoiceRoomParticipant(participantId, created.room.id, moderatorId, true).success) throw new Error('Participant invoked moderator mute control');
    if (!calls.assignVoiceRoomModerator(ownerId, created.room.id, moderatorId).success) throw new Error('Host could not assign moderator');
    if (!calls.muteVoiceRoomParticipant(moderatorId, created.room.id, participantId, true).success) throw new Error('Moderator could not mute participant');
    if (!calls.removeVoiceRoomParticipant(moderatorId, created.room.id, removableId).success) {
      calls.joinVoiceRoom(removableId, created.room.id, { deviceId: 'removable-a' });
      if (!calls.removeVoiceRoomParticipant(moderatorId, created.room.id, removableId).success) throw new Error('Moderator could not remove participant');
    }
    if (calls.joinVoiceRoom(removableId, created.room.id, { deviceId: 'removable-rejoin' }).success) throw new Error('Removed participant rejoined room');

    store.blockUser(ownerId, blockedId);
    if (calls.joinVoiceRoom(blockedId, created.room.id, { deviceId: 'blocked-device' }).success) throw new Error('Blocked account bypassed room authorization');
    if (calls.endVoiceRoom(moderatorId, created.room.id).success) throw new Error('Moderator ended host-owned room');
    if (!calls.endVoiceRoom(ownerId, created.room.id).success) throw new Error('Host could not end room');
    if (calls.joinVoiceRoom(participantId, created.room.id, { deviceId: 'late-device' }).success) throw new Error('Ended room accepted a new join');

    realtime.handleDisconnect('socket-owner');
    realtime.handleDisconnect('socket-moderator');
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/voice-rooms.test.ts')) {
  testVoiceRooms().then((result) => {
    console.log(result);
    if (!result.passed) process.exitCode = 1;
  });
}
