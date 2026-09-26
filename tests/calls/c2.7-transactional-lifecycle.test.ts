import { randomUUID } from 'node:crypto';
import { checkDatabaseConnection, getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CallsService } from '../../apps/api/src/modules/calls/calls.service.ts';
import { PostgresCallRepository } from '../../apps/api/src/modules/calls/postgres-call.repository.ts';
import { PostgresVoiceRoomRepository } from '../../apps/api/src/modules/calls/voice-room.repository.ts';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';
import { PostgresRealtimeEventJournalRepository } from '../../apps/api/src/modules/realtime/postgres-realtime-event-journal.repository.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { CallEndReason, CallStatus, CallType, NotificationType } from '../../packages/shared-types/src/index.ts';

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function createFixtureUser(
  pool: ReturnType<typeof getDatabasePool>,
  displayName: string,
  insertedAccountIds: string[],
  insertedProfileUserIds: string[],
): Promise<string> {
  while (true) {
    const userId = randomUUID();
    const suffix = randomUUID().replaceAll('-', '').slice(0, 18);
    const account = await pool.query<{ id: string }>(
      `INSERT INTO accounts (id, phone_number, handle, password_hash, password_salt, status)
       VALUES ($1::uuid, $2, $3, 'test-hash', 'test-salt', 'active')
       ON CONFLICT DO NOTHING RETURNING id`,
      [userId, `+1${suffix}`, `c27_${suffix}`],
    );
    if (!account.rows[0]) continue;
    insertedAccountIds.push(account.rows[0].id);
    const profile = await pool.query<{ user_id: string }>(
      `INSERT INTO profiles (user_id, full_name) VALUES ($1::uuid, $2)
       ON CONFLICT (user_id) DO NOTHING RETURNING user_id`,
      [userId, displayName],
    );
    if (profile.rows[0]) insertedProfileUserIds.push(profile.rows[0].user_id);
    return userId;
  }
}

async function withTransaction<T>(operation: (client: any) => Promise<T>): Promise<T> {
  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function testC27TransactionalLifecycle(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'C2.7: PostgreSQL call/room lifecycle and durable realtime journal';
  let ownerId = '';
  let recipientId = '';
  let thirdUserId = '';
  let outsiderId = '';
  let conversationId: string | undefined;
  let pool: ReturnType<typeof getDatabasePool> | undefined;
  const streams: string[] = [];
  const callIds: string[] = [];
  const insertedAccountIds: string[] = [];
  const insertedProfileUserIds: string[] = [];
  let insertedBlockId: string | undefined;
  let calls: CallsService | undefined;
  let callsRepository: PostgresCallRepository | undefined;
  let roomsRepository: PostgresVoiceRoomRepository | undefined;
  let journal: PostgresRealtimeEventJournalRepository | undefined;
  let realtime: RealtimeService | undefined;

  try {
    const health = await checkDatabaseConnection();
    if (!health.connected || health.database !== 'arewalink_v2_db') {
      throw new Error(health.error || `Expected PostgreSQL database arewalink_v2_db; connected=${health.database || 'none'}`);
    }

    pool = getDatabasePool();
    callsRepository = new PostgresCallRepository(pool);
    roomsRepository = new PostgresVoiceRoomRepository(pool);
    journal = new PostgresRealtimeEventJournalRepository(pool);
    realtime = new RealtimeService(AuthStore.getInstance(), undefined, undefined, roomsRepository);
    calls = new CallsService(AuthStore.getInstance(), realtime, NotificationsService.getInstance(), callsRepository, roomsRepository, journal);
    ownerId = await createFixtureUser(pool, 'C2.7 User 1', insertedAccountIds, insertedProfileUserIds);
    recipientId = await createFixtureUser(pool, 'C2.7 User 2', insertedAccountIds, insertedProfileUserIds);
    thirdUserId = await createFixtureUser(pool, 'C2.7 User 3', insertedAccountIds, insertedProfileUserIds);
    outsiderId = await createFixtureUser(pool, 'C2.7 User 4', insertedAccountIds, insertedProfileUserIds);
    const conversation = await pool.query<{ id: string }>(
      "INSERT INTO conversations (type, created_by, title) VALUES ('group', $1::uuid, 'C2.7 transactional fixture') RETURNING id",
      [ownerId],
    );
    conversationId = conversation.rows[0].id;
    await pool.query(
      `INSERT INTO conversation_members (conversation_id, user_id, role)
       VALUES ($1::uuid, $2::uuid, 'owner'), ($1::uuid, $3::uuid, 'member'), ($1::uuid, $4::uuid, 'member')`,
      [conversationId, ownerId, recipientId, thirdUserId],
    );

    let failedDeliveryEventId: string | undefined;
    const originalDelivery = realtime.deliverCanonicalToUsers.bind(realtime);
    let failNextDelivery = true;
    realtime.deliverCanonicalToUsers = (userIds, eventType, event) => {
      if (failNextDelivery) {
        failNextDelivery = false;
        failedDeliveryEventId = event.eventId;
        throw new Error('injected post-commit socket failure');
      }
      originalDelivery(userIds, eventType, event);
    };

    const initiated = await calls.initiateCall(ownerId, { recipientId, conversationId, type: CallType.AUDIO });
    assert(initiated.success && !!initiated.call, `Call initiation failed: ${initiated.error}`);
    const call = initiated.call;
    callIds.push(call.id);
    const callStream = `call:${call.id}`;
    streams.push(callStream);
    assert(/^[0-9a-f-]{36}$/i.test(call.id), 'New durable call ID is not a UUID.');
    assert(call.status === CallStatus.INITIATING, 'Committed call did not preserve INITIATING state.');
    assert(!!failedDeliveryEventId, 'The post-commit delivery failure hook did not run.');

    const persistedCall = await callsRepository.getForUser(call.id, ownerId);
    const firstReplay = await new PostgresRealtimeEventJournalRepository().replayAfterCursor(callStream, 0n);
    assert(persistedCall?.status === CallStatus.INITIATING, 'Call state did not commit with initiation.');
    assert(firstReplay.kind === 'replayed' && firstReplay.events.length === 1, 'Committed initiation event was not recoverable by a fresh journal repository.');
    assert(firstReplay.events[0].eventId === failedDeliveryEventId, 'Post-commit delivery and durable replay used different event IDs.');
    const recoveredCall = await new CallsService(
      AuthStore.getInstance(), realtime, NotificationsService.getInstance(),
      new PostgresCallRepository(pool), roomsRepository, journal,
    ).getCallSession(ownerId, call.id);
    assert(recoveredCall.success && recoveredCall.call?.status === CallStatus.INITIATING, 'A fresh CallsService instance did not recover the committed call.');
    assert(!(await calls.getCallSession(outsiderId, call.id)).success, 'A non-participant was authorized to recover the call.');

    const duplicateEventId = firstReplay.events[0].eventId;
    let journalFailureObserved = false;
    try {
      await withTransaction(async (client) => {
        await callsRepository.transitionCall(client, call.id, recipientId, CallStatus.RINGING);
        await journal.appendEvent({
          eventId: duplicateEventId,
          streamId: callStream,
          eventType: 'call:ringing',
          scopeType: 'call',
          scopeId: call.id,
          actorUserId: recipientId,
          payload: { callId: call.id },
        }, client);
      });
    } catch {
      journalFailureObserved = true;
    }
    assert(journalFailureObserved, 'Duplicate journal event ID did not fail the transaction.');
    assert((await callsRepository.getForUser(call.id, ownerId))?.status === CallStatus.INITIATING, 'Journal failure did not roll back call state.');

    let stateFailureObserved = false;
    try {
      await withTransaction(async (client) => {
        await journal.appendEvent({
          streamId: callStream,
          eventType: 'call:connected',
          scopeType: 'call',
          scopeId: call.id,
          actorUserId: ownerId,
          payload: { callId: call.id },
        }, client);
        await callsRepository.transitionCall(client, call.id, ownerId, CallStatus.CONNECTED);
      });
    } catch {
      stateFailureObserved = true;
    }
    assert(stateFailureObserved, 'Invalid call transition did not fail.');
    assert((await journal.getStreamHighWaterMark(callStream)) === 1n, 'Call state failure did not roll back the journal append.');

    const ringing = await calls.respondToCall(recipientId, call.id, 'ringing');
    assert(ringing.success && ringing.call?.status === CallStatus.RINGING, 'RINGING transition failed.');
    const accepted = await calls.respondToCall(recipientId, call.id, 'accept', 'recipient-device-a');
    assert(accepted.success && accepted.call?.status === CallStatus.CONNECTING, 'ACCEPTED/CONNECTING transaction failed.');
    const connected = await calls.markConnected(ownerId, call.id);
    assert(connected.success && connected.call?.status === CallStatus.CONNECTED, 'CONNECTED transition failed.');
    const ownerHistory = await calls.getCallHistory(ownerId);
    assert(ownerHistory.success && ownerHistory.calls.some((item) => item.id === call.id && item.peer.id === recipientId), 'PostgreSQL call history did not return the persisted call and peer.');
    let relayedSignal = false;
    const captureSignal = (payload: { callId?: string; signalType?: string }) => {
      relayedSignal = payload.callId === call.id && payload.signalType === 'offer';
    };
    realtime.on(`user:${recipientId}:call:signal`, captureSignal);
    const signal = await calls.relaySignal(ownerId, {
      callId: call.id,
      targetUserId: recipientId,
      signalType: 'offer',
      payload: { sdp: 'c2.7-test-offer' },
    });
    realtime.off(`user:${recipientId}:call:signal`, captureSignal);
    assert(signal.success && relayedSignal, 'PostgreSQL-authorized WebRTC signal was not relayed to the call peer.');
    const invalidSignal = await calls.relaySignal(ownerId, {
      callId: call.id,
      targetUserId: thirdUserId,
      signalType: 'offer',
      payload: {},
    });
    assert(!invalidSignal.success && invalidSignal.statusCode === 403, 'PostgreSQL call allowed signaling to a non-participant.');
    const mediaUpdate = await calls.updateMediaState(ownerId, { callId: call.id, isMuted: true, isVideoOff: true });
    assert(mediaUpdate.success, `PostgreSQL call media update failed: ${mediaUpdate.error}`);
    const participants = await callsRepository.getParticipants(pool, call.id);
    assert(participants.some((participant) => participant.userId === ownerId && participant.isMuted && participant.isVideoOff), 'PostgreSQL call media state was not persisted.');
    const ended = await calls.endCall(recipientId, call.id);
    assert(ended.success && ended.call?.status === CallStatus.ENDED, 'ENDED transition failed.');
    const duplicateEnd = await calls.endCall(recipientId, call.id);
    assert(!duplicateEnd.success, 'A duplicate terminal call transition was accepted.');

    const unauthorizedConversationCall = await calls.initiateCall(ownerId, { recipientId: outsiderId, conversationId, type: CallType.AUDIO });
    assert(!unauthorizedConversationCall.success && unauthorizedConversationCall.statusCode === 403, 'PostgreSQL call initiation accepted a non-member of the supplied conversation.');

    const cancelledCallResult = await calls.initiateCall(ownerId, { recipientId: thirdUserId, conversationId, type: CallType.VIDEO });
    assert(cancelledCallResult.success && !!cancelledCallResult.call, `Cancellation call initiation failed: ${cancelledCallResult.error}`);
    const cancelledCall = cancelledCallResult.call;
    callIds.push(cancelledCall.id);
    streams.push(`call:${cancelledCall.id}`);
    const cancelled = await calls.endCall(ownerId, cancelledCall.id, CallEndReason.CANCELLED);
    assert(cancelled.success && cancelled.call?.status === CallStatus.CANCELLED, 'PostgreSQL call cancellation did not persist CANCELLED.');
    const missedNotifications = NotificationsService.getInstance().getNotifications(thirdUserId).notifications;
    const missedNotificationCount = missedNotifications.filter((notification) => notification.type === NotificationType.CALL_MISSED && notification.metadata?.callId === cancelledCall.id).length;
    assert(missedNotificationCount === 1, 'Call cancellation did not create exactly one missed-call notification.');
    assert(!(await calls.endCall(ownerId, cancelledCall.id, CallEndReason.CANCELLED)).success, 'PostgreSQL duplicate cancellation was accepted.');
    assert(NotificationsService.getInstance().getNotifications(thirdUserId).notifications.filter((notification) => notification.type === NotificationType.CALL_MISSED && notification.metadata?.callId === cancelledCall.id).length === missedNotificationCount, 'Duplicate cancellation created another missed-call notification.');

    const blockedPair = await pool.query<{ id: string }>(
      'INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT (blocker_id, blocked_id) DO NOTHING RETURNING id',
      [ownerId, thirdUserId],
    );
    insertedBlockId = blockedPair.rows[0]?.id;
    const blockedCall = await calls.initiateCall(thirdUserId, { recipientId: ownerId, type: CallType.AUDIO });
    assert(!blockedCall.success && blockedCall.statusCode === 403, 'PostgreSQL call repository allowed a bidirectionally blocked call.');
    if (insertedBlockId) {
      await pool.query('DELETE FROM user_blocks WHERE id = $1::uuid', [insertedBlockId]);
      insertedBlockId = undefined;
    }

    const timeoutCallResult = await calls.initiateCall(ownerId, { recipientId: thirdUserId, conversationId, type: CallType.AUDIO });
    assert(timeoutCallResult.success && !!timeoutCallResult.call, `Timeout call initiation failed: ${timeoutCallResult.error}`);
    const timeoutCall = timeoutCallResult.call;
    callIds.push(timeoutCall.id);
    const timeoutStream = `call:${timeoutCall.id}`;
    streams.push(timeoutStream);
    let liveTimeoutEventId: string | undefined;
    const captureTimeoutEvent = (payload: unknown) => {
      liveTimeoutEventId = realtime!.getReplayMetadata(payload)?.eventId;
    };
    realtime.on(`user:${ownerId}:call:timeout`, captureTimeoutEvent);
    await calls.handleTimeout(timeoutCall.id);
    realtime.off(`user:${ownerId}:call:timeout`, captureTimeoutEvent);
    const timedOutCall = await callsRepository.getForUser(timeoutCall.id, ownerId);
    assert(timedOutCall?.status === CallStatus.TIMEOUT, 'Timeout did not persist the TIMEOUT terminal state.');
    const timeoutJournal = await pool.query<{ event_id: string; event_type: string }>(
      'SELECT event_id, event_type FROM realtime_event_journal WHERE stream_id = $1',
      [timeoutStream],
    );
    const timeoutEvents = timeoutJournal.rows.filter((event) => event.event_type === 'call:timeout');
    assert(timeoutEvents.length === 1, `Expected exactly one durable call:timeout event, found ${timeoutEvents.length}.`);
    assert(!timeoutJournal.rows.some((event) => event.event_type === 'call:ended'), 'Timeout transition created a durable call:ended event.');
    assert(!!liveTimeoutEventId && timeoutEvents[0].event_id === liveTimeoutEventId, 'Live timeout and durable journal event identities differ.');

    const racedCallResult = await calls.initiateCall(ownerId, { recipientId, conversationId, type: CallType.VIDEO });
    assert(racedCallResult.success && !!racedCallResult.call, `Second call initiation failed: ${racedCallResult.error}`);
    const racedCall = racedCallResult.call;
    callIds.push(racedCall.id);
    const racedStream = `call:${racedCall.id}`;
    streams.push(racedStream);
    const concurrentTransitions = await Promise.allSettled([
      withTransaction(async (client) => {
        await callsRepository.transitionCall(client, racedCall.id, recipientId, CallStatus.RINGING);
        await journal.appendEvent({ streamId: racedStream, eventType: 'call:ringing', scopeType: 'call', scopeId: racedCall.id, actorUserId: recipientId, payload: { callId: racedCall.id } }, client);
      }),
      withTransaction(async (client) => {
        await callsRepository.transitionCall(client, racedCall.id, recipientId, CallStatus.RINGING);
        await journal.appendEvent({ streamId: racedStream, eventType: 'call:ringing', scopeType: 'call', scopeId: racedCall.id, actorUserId: recipientId, payload: { callId: racedCall.id } }, client);
      }),
    ]);
    assert(concurrentTransitions.filter((result) => result.status === 'fulfilled').length === 1, 'Concurrent call transition did not serialize to one winner.');
    const deviceAccepts = await Promise.all([
      calls.respondToCall(recipientId, racedCall.id, 'accept', 'recipient-device-a'),
      calls.respondToCall(recipientId, racedCall.id, 'accept', 'recipient-device-b'),
    ]);
    assert(deviceAccepts.filter((result) => result.success).length === 1, 'Two devices both accepted the same call transition.');
    assert((await callsRepository.getParticipants(getDatabasePool(), racedCall.id)).length === 2, 'Call participants were duplicated by concurrent device response.');

    const createdRoom = await calls.createVoiceRoom(ownerId, { conversationId: conversationId!, type: 'video', title: 'C2.7 room' });
    assert(createdRoom.success && !!createdRoom.room, `Room creation failed: ${createdRoom.error}`);
    const roomId = createdRoom.room.id;
    const roomStream = `voice-room:${roomId}`;
    streams.push(roomStream);
    assert(/^[0-9a-f-]{36}$/i.test(roomId), 'New durable room ID is not a UUID.');

    const failedJoinEventId = (await journal.replayAfterCursor(roomStream, 0n));
    assert(failedJoinEventId.kind === 'replayed' && failedJoinEventId.events.length === 1, 'Room-created event was not journaled.');
    let failedJoinRolledBack = false;
    try {
      await withTransaction(async (client) => {
        await roomsRepository.join(client, roomId, ownerId, { deviceId: 'owner-device-a', sessionId: 'owner-session-a' });
        await journal.appendEvent({
          eventId: failedJoinEventId.events[0].eventId,
          streamId: roomStream,
          eventType: 'room:participant-updated',
          scopeType: 'voice_room',
          scopeId: roomId,
          actorUserId: ownerId,
          payload: { roomId },
        }, client);
      });
    } catch {
      failedJoinRolledBack = true;
    }
    assert(failedJoinRolledBack, 'Duplicate room journal ID did not fail JOIN.');
    assert((await roomsRepository.get(roomId, ownerId))?.participants.length === 0, 'Failed room JOIN left participant state behind.');

    const ownerFirst = await calls.joinVoiceRoom(ownerId, roomId, { deviceId: 'owner-device-a', sessionId: 'owner-session-a' });
    assert(ownerFirst.success, `First device join failed: ${ownerFirst.error}`);
    const ownerDuplicate = await calls.joinVoiceRoom(ownerId, roomId, { deviceId: 'owner-device-a', sessionId: 'owner-session-a' });
    assert(ownerDuplicate.success, 'Duplicate same-device room join was not safely idempotent.');
    const ownerSecond = await calls.joinVoiceRoom(ownerId, roomId, { deviceId: 'owner-device-b', sessionId: 'owner-session-b' });
    assert(ownerSecond.success, 'Second device room join failed.');
    const joinedReplay = await new PostgresRealtimeEventJournalRepository(pool).replayAfterCursor(roomStream, 0n);
    assert(joinedReplay.kind === 'replayed' && joinedReplay.events.length === 3, 'Room JOIN events were not durably journaled with duplicate same-device JOIN suppressed.');

    let leaveRollbackObserved = false;
    try {
      await withTransaction(async (client) => {
        await roomsRepository.leave(client, roomId, ownerId, 'owner-device-b');
        await journal.appendEvent({
          eventId: failedJoinEventId.events[0].eventId,
          streamId: roomStream,
          eventType: 'room:left',
          scopeType: 'voice_room',
          scopeId: roomId,
          actorUserId: ownerId,
          payload: { roomId, userId: ownerId },
        }, client);
      });
    } catch {
      leaveRollbackObserved = true;
    }
    assert(leaveRollbackObserved, 'Duplicate event ID did not fail room LEAVE.');
    const afterFailedLeave = await roomsRepository.get(roomId, ownerId);
    assert(afterFailedLeave?.participants.find((participant) => participant.userId === ownerId)?.deviceIds.length === 2, 'Failed room LEAVE changed durable device membership.');

    const leftOneDevice = await calls.leaveVoiceRoom(ownerId, roomId, 'owner-device-a');
    assert(leftOneDevice.success && leftOneDevice.room?.participants.find((participant) => participant.userId === ownerId)?.state === 'active', 'Leaving one device incorrectly ended account participation.');
    const leftLastDevice = await calls.leaveVoiceRoom(ownerId, roomId, 'owner-device-b');
    assert(leftLastDevice.success && leftLastDevice.room?.participants.find((participant) => participant.userId === ownerId)?.state === 'left', 'Leaving the last device did not mark the participant left.');
    const leftReplay = await journal.replayAfterCursor(roomStream, 3n);
    assert(leftReplay.kind === 'replayed' && leftReplay.events.length === 2, 'Room LEAVE state changes were not durably replayable.');

    const participantJoin = await calls.joinVoiceRoom(recipientId, roomId, { deviceId: 'recipient-device-a', sessionId: 'recipient-session-a' });
    assert(participantJoin.success, `Second user join failed: ${participantJoin.error}`);
    const unauthorizedReplay = await roomsRepository.canReplay(roomId, thirdUserId);
    assert(unauthorizedReplay, 'Current group member was unexpectedly denied room replay.');
    assert(!(await roomsRepository.canReplay(roomId, outsiderId)), 'A non-member was authorized for room replay.');

    let endRollbackObserved = false;
    try {
      await withTransaction(async (client) => {
        await roomsRepository.end(client, roomId, ownerId);
        await journal.appendEvent({
          eventId: failedJoinEventId.events[0].eventId,
          streamId: roomStream,
          eventType: 'room:terminated',
          scopeType: 'voice_room',
          scopeId: roomId,
          actorUserId: ownerId,
          payload: { roomId },
        }, client);
      });
    } catch {
      endRollbackObserved = true;
    }
    assert(endRollbackObserved, 'Duplicate event ID did not fail room END.');
    assert((await roomsRepository.get(roomId, ownerId))?.status === 'active', 'Failed room END left the room ended.');

    const endedRoom = await calls.endVoiceRoom(ownerId, roomId);
    assert(endedRoom.success && endedRoom.room?.status === 'ended', `Room END failed: ${endedRoom.error}`);
    assert(!(await calls.joinVoiceRoom(thirdUserId, roomId, { deviceId: 'late-device' })).success, 'Ended room accepted a later JOIN.');
    await pool.query("UPDATE voice_room_participants SET state = 'removed' WHERE room_id = $1::uuid AND account_id = $2::uuid", [roomId, recipientId]);
    assert(!(await roomsRepository.canReplay(roomId, recipientId)), 'A removed participant was authorized for room replay.');

    const racingRoomResult = await calls.createVoiceRoom(ownerId, { conversationId: conversationId!, type: 'voice' });
    assert(racingRoomResult.success && !!racingRoomResult.room, `Concurrent room fixture creation failed: ${racingRoomResult.error}`);
    const racingRoomId = racingRoomResult.room.id;
    streams.push(`voice-room:${racingRoomId}`);
    const competingRoomMutations = await Promise.all([
      calls.joinVoiceRoom(thirdUserId, racingRoomId, { deviceId: 'race-device' }),
      calls.endVoiceRoom(ownerId, racingRoomId),
    ]);
    assert(competingRoomMutations.some((result) => result.success), 'Concurrent room join/end produced no committed operation.');
    assert((await roomsRepository.get(racingRoomId, ownerId))?.status === 'ended', 'Concurrent room end/join left the room active.');

    const gapStream = `call:${randomUUID()}`;
    streams.push(gapStream);
    for (let index = 0; index < 3; index += 1) {
      await journal.appendEvent({ streamId: gapStream, eventType: 'call:incoming', scopeType: 'call', scopeId: randomUUID(), payload: { index } });
    }
    await pool.query('DELETE FROM realtime_event_journal WHERE stream_id = $1 AND stream_sequence = 2', [gapStream]);
    assert((await journal.replayAfterCursor(gapStream, 0n)).kind === 'sequence_gap', 'Interior durable replay gap was silently skipped.');

    const expiredStream = `voice-room:${randomUUID()}`;
    streams.push(expiredStream);
    await journal.appendEvent({ streamId: expiredStream, eventType: 'room:state', scopeType: 'voice_room', scopeId: randomUUID(), payload: { roomId: expiredStream.slice('voice-room:'.length) } });
    await pool.query('UPDATE realtime_event_journal SET retention_expires_at = CURRENT_TIMESTAMP - INTERVAL \'1 minute\' WHERE stream_id = $1', [expiredStream]);
    await journal.deleteExpiredEvents();
    assert((await journal.replayAfterCursor(expiredStream, 0n)).kind === 'cursor_expired', 'All-deleted retained history did not require reconciliation.');

    return { name, passed: true };
  } catch (error) {
    return { name, passed: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    calls?.clearAllTimeouts();
    if (pool && streams.length > 0) {
      await pool.query('DELETE FROM realtime_event_journal WHERE stream_id = ANY($1::text[])', [streams]).catch(() => undefined);
      await pool.query('DELETE FROM realtime_event_stream_counters WHERE stream_id = ANY($1::text[])', [streams]).catch(() => undefined);
    }
    if (pool && conversationId) await pool.query('DELETE FROM conversations WHERE id = $1::uuid', [conversationId]).catch(() => undefined);
    if (pool && insertedBlockId) await pool.query('DELETE FROM user_blocks WHERE id = $1::uuid', [insertedBlockId]).catch(() => undefined);
    if (pool && insertedProfileUserIds.length > 0) await pool.query('DELETE FROM profiles WHERE user_id = ANY($1::uuid[])', [insertedProfileUserIds]).catch(() => undefined);
    if (pool && insertedAccountIds.length > 0) await pool.query('DELETE FROM accounts WHERE id = ANY($1::uuid[])', [insertedAccountIds]).catch(() => undefined);
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/c2.7-transactional-lifecycle.test.ts')) {
  testC27TransactionalLifecycle().then((result) => {
    console.log(result);
    if (!result.passed) process.exitCode = 1;
  });
}