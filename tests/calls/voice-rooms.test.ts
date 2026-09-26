import { randomUUID } from 'node:crypto';
import { checkDatabaseConnection, getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { CallsService } from '../../apps/api/src/modules/calls/calls.service.ts';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { DevicePlatform, UserRole } from '../../packages/shared-types/src/index.ts';
import { testC27TransactionalLifecycle } from './c2.7-transactional-lifecycle.test.ts';

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function testVoiceRoomSecurity(): Promise<void> {
  const ownerId = 'a1111111-1111-4111-8111-111111111111';
  const adminId = 'a2222222-2222-4222-8222-222222222222';
  const moderatorId = 'a3333333-3333-4333-8333-333333333333';
  const participantId = 'a4444444-4444-4444-8444-444444444444';
  const blockedId = 'a5555555-5555-4555-8555-555555555555';
  const outsiderId = 'a6666666-6666-4666-8666-666666666666';
  const store = AuthStore.getInstance();
  store.resetForTesting();
  const realtime = new RealtimeService(store);
  const calls = new CallsService(store, realtime, NotificationsService.getInstance());
  const connectedSockets: string[] = [];
  const insertedAccountIds: string[] = [];
  const insertedProfileIds: string[] = [];
  let pool: ReturnType<typeof getDatabasePool> | undefined;
  let conversationId: string | undefined;
  let databaseRoomId: string | undefined;
  let insertedBlockId: string | undefined;

  try {
    const health = await checkDatabaseConnection();
    if (!health.connected || health.database !== 'arewalink_v2_db') {
      throw new Error(health.error || `Expected PostgreSQL database arewalink_v2_db; connected=${health.database || 'none'}`);
    }
    pool = getDatabasePool();

    for (const [index, userId] of [ownerId, adminId, moderatorId, participantId, blockedId, outsiderId].entries()) {
      const suffix = randomUUID().replaceAll('-', '').slice(0, 18);
      const account = await pool.query<{ id: string }>(
        `INSERT INTO accounts (id, phone_number, handle, password_hash, password_salt, status)
         VALUES ($1::uuid, $2, $3, 'test-hash', 'test-salt', 'active')
         ON CONFLICT (id) DO NOTHING RETURNING id`,
        [userId, `+1${suffix}`, `vrsecurity_${suffix}`],
      );
      if (account.rows[0]) insertedAccountIds.push(account.rows[0].id);
      const existing = await pool.query<{ status: string }>('SELECT status FROM accounts WHERE id = $1::uuid', [userId]);
      assert(existing.rows[0]?.status === 'active', `Room security fixture account is not active: ${userId}`);
      const profile = await pool.query<{ user_id: string }>(
        `INSERT INTO profiles (user_id, full_name) VALUES ($1::uuid, $2)
         ON CONFLICT (user_id) DO NOTHING RETURNING user_id`,
        [userId, `Voice Room Security ${index + 1}`],
      );
      if (profile.rows[0]) insertedProfileIds.push(profile.rows[0].user_id);
    }

    const group = store.createGroupConversation(ownerId, {
      title: 'Voice Room Security Regression',
      memberUserIds: [moderatorId, participantId, blockedId],
    });
    assert(group.success && !!group.conversation, `AuthStore security group fixture failed: ${group.error}`);

    const memoryRoomResult = store.createVoiceRoom(ownerId, { conversationId: group.conversation.id, type: 'video', title: 'Security room' });
    assert(memoryRoomResult.success && !!memoryRoomResult.room, `AuthStore security room fixture failed: ${memoryRoomResult.error}`);
    const memoryRoomId = memoryRoomResult.room.id;
    for (const [userId, deviceId] of [
      [ownerId, 'memory-owner-device'],
      [moderatorId, 'memory-moderator-device'],
      [participantId, 'memory-participant-device'],
      [blockedId, 'memory-blocked-device'],
    ] as const) {
      assert(store.joinVoiceRoom(memoryRoomId, userId, { deviceId }).success, `Could not join AuthStore security room: ${userId}`);
    }

    const selfMute = calls.updateVoiceRoomMedia(participantId, { roomId: memoryRoomId, isMuted: true });
    assert(selfMute.success && selfMute.participant?.isMuted === true, 'Active participant could not mute their own media.');
    const unauthorizedMute = calls.muteVoiceRoomParticipant(participantId, memoryRoomId, moderatorId, true);
    assert(!unauthorizedMute.success && unauthorizedMute.statusCode === 403, 'Participant was allowed to mute another participant.');
    const moderatorAssigned = calls.assignVoiceRoomModerator(ownerId, memoryRoomId, moderatorId);
    assert(moderatorAssigned.success && moderatorAssigned.participant?.role === 'moderator', 'Host could not assign a room moderator.');
    const unauthorizedModeratorAssignment = calls.assignVoiceRoomModerator(moderatorId, memoryRoomId, participantId);
    assert(!unauthorizedModeratorAssignment.success && unauthorizedModeratorAssignment.statusCode === 403, 'Non-host was allowed to assign a moderator.');

    const authorizedMute = calls.muteVoiceRoomParticipant(moderatorId, memoryRoomId, participantId, true);
    assert(authorizedMute.success && authorizedMute.participant?.isMuted === true, 'Moderator could not mute an active participant.');
    const unauthorizedRemoval = calls.removeVoiceRoomParticipant(participantId, memoryRoomId, blockedId);
    assert(!unauthorizedRemoval.success && unauthorizedRemoval.statusCode === 403, 'Participant was allowed to remove another participant.');
    const moderatorCannotRemoveHost = calls.removeVoiceRoomParticipant(moderatorId, memoryRoomId, ownerId);
    assert(!moderatorCannotRemoveHost.success && moderatorCannotRemoveHost.statusCode === 403, 'Moderator was allowed to remove the room host.');
    const authorizedRemoval = calls.removeVoiceRoomParticipant(moderatorId, memoryRoomId, blockedId);
    assert(authorizedRemoval.success && authorizedRemoval.participant?.state === 'removed', 'Moderator could not remove an active non-host participant.');

    store.blockUser(ownerId, blockedId);
    const blockedMemoryJoin = store.joinVoiceRoom(memoryRoomId, blockedId, { deviceId: 'memory-blocked-rejoin' });
    assert(!blockedMemoryJoin.success && blockedMemoryJoin.statusCode === 403, 'Bidirectionally blocked user was allowed to rejoin the room.');
    assert(!store.getVoiceRoom(memoryRoomId, blockedId).success, 'Blocked user retained room snapshot access.');

    const dbGroup = await pool.query<{ id: string }>(
      "INSERT INTO conversations (type, created_by, title) VALUES ('group', $1::uuid, 'Voice Room Subscription Security') RETURNING id",
      [ownerId],
    );
    conversationId = dbGroup.rows[0].id;
    await pool.query(
      `INSERT INTO conversation_members (conversation_id, user_id, role)
       VALUES ($1::uuid, $2::uuid, 'owner'), ($1::uuid, $3::uuid, 'member'),
              ($1::uuid, $4::uuid, 'member'), ($1::uuid, $5::uuid, 'member')`,
      [conversationId, ownerId, moderatorId, blockedId, adminId],
    );
    const block = await pool.query<{ id: string }>(
      'INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT (blocker_id, blocked_id) DO NOTHING RETURNING id',
      [ownerId, adminId],
    );
    insertedBlockId = block.rows[0]?.id;
    const created = await calls.createVoiceRoom(ownerId, { conversationId, type: 'voice', title: 'Subscription security room' });
    assert(created.success && !!created.room, `PostgreSQL room fixture failed: ${created.error}`);
    databaseRoomId = created.room.id;

    const sessionUsers = [
      { userId: ownerId, role: UserRole.USER },
      { userId: moderatorId, role: UserRole.MODERATOR },
      { userId: adminId, role: UserRole.ADMIN },
      { userId: outsiderId, role: UserRole.USER },
    ];
    for (const { userId, role } of sessionUsers) {
      const sessionId = `voice-room-security-${randomUUID()}`;
      const deviceId = `device-${randomUUID()}`;
      const now = new Date().toISOString();
      store.createSession({
        id: sessionId,
        userId,
        deviceId,
        deviceName: 'Voice room security test',
        platform: DevicePlatform.WEB,
        ipAddress: '127.0.0.1',
        refreshTokenHash: `hash-${sessionId}`,
        isRevoked: false,
        isActive: true,
        lastActiveAt: now,
        createdAt: now,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      });
      const token = CryptoService.generateToken({ sub: userId, sessionId, role, deviceId, tokenType: 'access' });
      const socketId = `voice-room-security-socket-${userId}`;
      assert(realtime.handleConnection(socketId, `Bearer ${token}`).success, `Could not authenticate room subscription fixture: ${userId}`);
      connectedSockets.push(socketId);
    }

    const ownerSubscription = await realtime.subscribeToVoiceRoom(`voice-room-security-socket-${ownerId}`, databaseRoomId);
    const moderatorSubscription = await realtime.subscribeToVoiceRoom(`voice-room-security-socket-${moderatorId}`, databaseRoomId);
    const blockedSubscription = await realtime.subscribeToVoiceRoom(`voice-room-security-socket-${adminId}`, databaseRoomId);
    const outsiderSubscription = await realtime.subscribeToVoiceRoom(`voice-room-security-socket-${outsiderId}`, databaseRoomId);
    assert(ownerSubscription.success && moderatorSubscription.success, 'Authorized room members could not subscribe.');
    assert(!blockedSubscription.success && blockedSubscription.statusCode === 403, 'Blocked room member was allowed to subscribe.');
    assert(!outsiderSubscription.success && outsiderSubscription.statusCode === 403, 'Non-member was allowed to subscribe to the room.');
  } finally {
    calls.clearAllTimeouts();
    for (const socketId of connectedSockets) realtime.handleDisconnect(socketId);
    if (pool && databaseRoomId) {
      const roomStream = `voice-room:${databaseRoomId}`;
      await pool.query('DELETE FROM realtime_event_journal WHERE stream_id = $1', [roomStream]).catch(() => undefined);
      await pool.query('DELETE FROM realtime_event_stream_counters WHERE stream_id = $1', [roomStream]).catch(() => undefined);
    }
    if (pool && conversationId) await pool.query('DELETE FROM conversations WHERE id = $1::uuid', [conversationId]).catch(() => undefined);
    if (pool && insertedBlockId) await pool.query('DELETE FROM user_blocks WHERE id = $1::uuid', [insertedBlockId]).catch(() => undefined);
    if (pool && insertedProfileIds.length > 0) await pool.query('DELETE FROM profiles WHERE user_id = ANY($1::uuid[])', [insertedProfileIds]).catch(() => undefined);
    if (pool && insertedAccountIds.length > 0) await pool.query('DELETE FROM accounts WHERE id = ANY($1::uuid[])', [insertedAccountIds]).catch(() => undefined);
  }
}

export async function testVoiceRooms(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 20: Voice rooms, group participants, authority and realtime';
  const lifecycle = await testC27TransactionalLifecycle();
  if (!lifecycle.passed) return lifecycle;
  try {
    await testVoiceRoomSecurity();
    return { name, passed: true };
  } catch (error) {
    return { name, passed: false, error: error instanceof Error ? error.message : String(error) };
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/voice-rooms.test.ts')) {
  testVoiceRooms().then((result) => {
    console.log(result);
    if (!result.passed) process.exitCode = 1;
  });
}
