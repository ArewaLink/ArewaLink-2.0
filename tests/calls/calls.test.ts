import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { CallsService } from '../../apps/api/src/modules/calls/calls.service.ts';
import { CallsController } from '../../apps/api/src/modules/calls/calls.controller.ts';
import type { PostgresCallRepository } from '../../apps/api/src/modules/calls/postgres-call.repository.ts';
import type { PostgresVoiceRoomRepository } from '../../apps/api/src/modules/calls/voice-room.repository.ts';
import type { PostgresRealtimeEventJournalRepository } from '../../apps/api/src/modules/realtime/postgres-realtime-event-journal.repository.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';
import {
  CallType,
  CallStatus,
  CallEndReason,
  UserRole,
  DevicePlatform,
} from '../../packages/shared-types/src/index.ts';

export async function testVoiceAndVideoCallingFoundation(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const name = 'Step 12: Voice & Video Calling Foundation, WebRTC Signaling & Authoritative State Machine';

  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const realtime = RealtimeService.getInstance();
    realtime.resetForTesting();
    const notifications = NotificationsService.getInstance();
    const aminaId = 'a1111111-1111-4111-8111-111111111111';
    const abubakarId = 'a2222222-2222-4222-8222-222222222222';
    const fatimaId = 'a3333333-3333-4333-8333-333333333333';
    const zainabId = 'a5555555-5555-4555-8555-555555555555';
    const repository = {
      getForUser: async (callId: string, userId: string) => {
        const result = store.getCallSession(callId, userId);
        return result.success ? result.call : undefined;
      },
      getHistory: async (userId: string, query?: { limit?: number; offset?: number; type?: CallType; status?: CallStatus }) => {
        const result = store.getCallHistory(userId, query);
        return { calls: result.calls, total: result.total };
      },
    } as unknown as PostgresCallRepository;
    const calls = new CallsService(
      store,
      realtime,
      notifications,
      repository,
      {} as PostgresVoiceRoomRepository,
      {} as PostgresRealtimeEventJournalRepository,
    );
    calls.clearAllTimeouts();

    const initialHistory = store.getCallHistory(aminaId);
    if (!initialHistory.success || initialHistory.calls.length === 0 || !initialHistory.calls[0].peer.displayName) {
      throw new Error('Expected seeded in-memory call history with normalized peer metadata.');
    }

    const initiation = store.createCallSession(aminaId, abubakarId, CallType.AUDIO);
    if (!initiation.success || !initiation.call) throw new Error(`Failed to initiate an in-memory voice call: ${initiation.error}`);
    const call = initiation.call;
    if (call.status !== CallStatus.INITIATING || call.type !== CallType.AUDIO) throw new Error('Call session initialized with incorrect status or type.');
    const recipientHistory = store.getCallHistory(abubakarId);
    if (!recipientHistory.calls.some((item) => item.id === call.id && item.direction === 'incoming' && item.peer.id === aminaId)) {
      throw new Error('Incoming call was not visible in the recipient call history.');
    }

    if (store.getCallSession(call.id, fatimaId).success) throw new Error('Non-participant accessed a private call session.');
    if (store.updateCallStatus(call.id, fatimaId, CallStatus.CONNECTED).success) throw new Error('Non-participant modified call state.');
    if (store.updateCallStatus(call.id, aminaId, CallStatus.CONNECTED).success) throw new Error('Illegal INITIATING-to-CONNECTED transition was accepted.');

    const ringing = store.updateCallStatus(call.id, abubakarId, CallStatus.RINGING);
    if (!ringing.success || ringing.call?.status !== CallStatus.RINGING) throw new Error('Call did not transition to RINGING.');
    const accepted = store.updateCallStatus(call.id, abubakarId, CallStatus.ACCEPTED);
    if (!accepted.success || accepted.call?.status !== CallStatus.ACCEPTED) throw new Error('Call did not transition to ACCEPTED.');
    const connecting = store.updateCallStatus(call.id, abubakarId, CallStatus.CONNECTING);
    if (!connecting.success || connecting.call?.status !== CallStatus.CONNECTING) throw new Error('Call did not transition to CONNECTING.');
    const connected = store.updateCallStatus(call.id, aminaId, CallStatus.CONNECTED);
    if (!connected.success || !connected.call?.answeredAt) throw new Error('Call did not transition to CONNECTED with an answer timestamp.');

    let signalReceived = false;
    const captureSignal = (payload: { callId?: string; signalType?: string }) => {
      signalReceived = payload.callId === call.id && payload.signalType === 'offer';
    };
    realtime.on(`user:${abubakarId}:call:signal`, captureSignal);
    const relayed = await calls.relaySignal(aminaId, {
      callId: call.id,
      targetUserId: abubakarId,
      signalType: 'offer',
      payload: { sdp: 'test-offer' },
    });
    realtime.off(`user:${abubakarId}:call:signal`, captureSignal);
    if (!relayed.success || !signalReceived) throw new Error('Authorized WebRTC signaling was not relayed to the peer.');
    const invalidRelay = await calls.relaySignal(aminaId, {
      callId: call.id,
      targetUserId: fatimaId,
      signalType: 'offer',
      payload: {},
    });
    if (invalidRelay.success || invalidRelay.statusCode !== 403) throw new Error('WebRTC signaling was relayed to a non-participant.');

    if (!store.updateCallMediaState(call.id, aminaId, true, true).success) throw new Error('Participant media state could not be updated.');
    if (store.updateCallMediaState(call.id, fatimaId, true, true).success) throw new Error('Non-participant changed call media state.');

    const ended = store.updateCallStatus(call.id, abubakarId, CallStatus.ENDED, { reason: CallEndReason.NORMAL });
    if (!ended.success || ended.call?.status !== CallStatus.ENDED || ended.call.endedReason !== CallEndReason.NORMAL) {
      throw new Error('Normal call termination did not preserve its terminal state and reason.');
    }
    if (store.updateCallStatus(call.id, aminaId, CallStatus.CONNECTED).success) throw new Error('Terminal call state was allowed to transition again.');

    const unauthorizedConversationCall = store.createCallSession(aminaId, zainabId, CallType.AUDIO, call.conversationId);
    if (unauthorizedConversationCall.success) throw new Error('Call initiation allowed a recipient outside the conversation.');

    const cancelledCall = store.createCallSession(aminaId, zainabId, CallType.VIDEO);
    if (!cancelledCall.success || !cancelledCall.call) throw new Error('Failed to create a video call for cancellation coverage.');
    const cancelled = store.updateCallStatus(cancelledCall.call.id, aminaId, CallStatus.CANCELLED, { reason: CallEndReason.CANCELLED });
    if (!cancelled.success || cancelled.call?.status !== CallStatus.CANCELLED) throw new Error('Ringing call cancellation failed.');
    if (store.updateCallStatus(cancelledCall.call.id, aminaId, CallStatus.CANCELLED).success) throw new Error('Duplicate cancellation was accepted.');

    const rejectedCall = store.createCallSession(aminaId, fatimaId, CallType.AUDIO);
    if (!rejectedCall.success || !rejectedCall.call) throw new Error('Failed to create a call for rejection coverage.');
    const rejected = store.updateCallStatus(rejectedCall.call.id, fatimaId, CallStatus.DECLINED, { reason: CallEndReason.DECLINED });
    if (!rejected.success || rejected.call?.status !== CallStatus.DECLINED || rejected.call.endedReason !== CallEndReason.DECLINED) {
      throw new Error('Call rejection did not preserve its terminal state and reason.');
    }

    const timeoutCall = store.createCallSession(aminaId, fatimaId, CallType.AUDIO);
    if (!timeoutCall.success || !timeoutCall.call) throw new Error('Failed to create a call for timeout state coverage.');
    const timedOut = store.updateCallStatus(timeoutCall.call.id, aminaId, CallStatus.TIMEOUT, { reason: CallEndReason.TIMEOUT });
    if (!timedOut.success || timedOut.call?.status !== CallStatus.TIMEOUT || timedOut.call.endedReason !== CallEndReason.TIMEOUT) {
      throw new Error('Timeout did not produce the TIMEOUT terminal state.');
    }

    store.blockUser(aminaId, fatimaId);
    const blockedCall = store.createCallSession(fatimaId, aminaId, CallType.AUDIO);
    if (blockedCall.success || blockedCall.statusCode !== 403) throw new Error('Blocked user was able to initiate a call.');
    store.unblockUser(aminaId, fatimaId);

    const sessionId = 'step12-memory-session';
    const now = new Date().toISOString();
    store.createSession({
      id: sessionId,
      userId: aminaId,
      deviceId: 'step12-memory-device',
      deviceName: 'Step 12 in-memory test',
      platform: DevicePlatform.WEB,
      ipAddress: '127.0.0.1',
      refreshTokenHash: 'step12-test-hash',
      isRevoked: false,
      isActive: true,
      lastActiveAt: now,
      createdAt: now,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    });
    const token = CryptoService.generateToken({ sub: aminaId, sessionId, role: UserRole.USER, deviceId: 'step12-memory-device' });
    const authHeader = `Bearer ${token}`;
    const controller = new CallsController(calls);
    const rtcConfig = await controller.getRtcConfig(authHeader);
    if (!rtcConfig.success || !('data' in rtcConfig) || !rtcConfig.data.iceServers.length) throw new Error('CallsController failed to return RTC configuration.');
    const historyResponse = await controller.getCallHistory(authHeader);
    if (!historyResponse.success || !('data' in historyResponse) || !historyResponse.data.some((item) => item.id === call.id)) {
      throw new Error('CallsController failed to return in-memory call history.');
    }
    const invalidInitiation = await controller.initiateCall(authHeader, {} as never);
    if (invalidInitiation.success) throw new Error('CallsController accepted call initiation without a recipient.');

    return { name, passed: true };
  } catch (error) {
    return { name, passed: false, error: error instanceof Error ? error.message : String(error) };
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/calls.test.ts')) {
  const result = await testVoiceAndVideoCallingFoundation();
  console.log(result);
  if (!result.passed) process.exit(1);
}