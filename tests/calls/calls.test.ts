import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { CallsService } from '../../apps/api/src/modules/calls/calls.service.ts';
import { CallsController } from '../../apps/api/src/modules/calls/calls.controller.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';
import {
  CallType,
  CallStatus,
  CallEndReason,
  NotificationType,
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

    const notifService = NotificationsService.getInstance();
    const callsService = CallsService.getInstance();
    callsService.clearAllTimeouts();

    const aminaId = 'a1111111-1111-4111-8111-111111111111'; // Doctor
    const abubakarId = 'a2222222-2222-4222-8222-222222222222'; // Admin
    const fatimaId = 'a3333333-3333-4333-8333-333333333333'; // Moderator
    const zainabId = 'a4444444-4444-4444-8444-444444444444'; // Doctor

    // =========================================================================
    // 1. VERIFY SEEDED CALL RECORDS & HISTORY
    // =========================================================================
    const aminaHistory = await callsService.getCallHistory(aminaId);
    if (!aminaHistory.success || aminaHistory.calls.length === 0) {
      return { name, passed: false, error: 'Expected seeded calls for Amina, but none found' };
    }

    const firstSeed = aminaHistory.calls[0];
    if (!firstSeed.peer || !firstSeed.peer.id || !firstSeed.peer.displayName) {
      return { name, passed: false, error: 'Call history item missing normalized peer metadata' };
    }

    // =========================================================================
    // 2. INITIATE NEW VOICE CALL SESSION
    // =========================================================================
    let realtimeIncomingEmitted = false;
    realtime.on('call:incoming', (payload: any) => {
      if (payload.caller?.id === aminaId) {
        realtimeIncomingEmitted = true;
      }
    });

    const initRes = await callsService.initiateCall(aminaId, {
      recipientId: abubakarId,
      type: CallType.AUDIO,
    });

    if (!initRes.success || !initRes.call) {
      return { name, passed: false, error: `Failed to initiate voice call: ${initRes.error}` };
    }

    const call1 = initRes.call;
    if (call1.status !== CallStatus.INITIATING || call1.type !== CallType.AUDIO) {
      return { name, passed: false, error: 'Call session initialized with incorrect status or type' };
    }

    if (!realtimeIncomingEmitted) {
      return { name, passed: false, error: 'Expected call:incoming realtime event to be emitted to recipient' };
    }

    // =========================================================================
    // 3. ANTI-IDOR & PARTICIPANT AUTHORIZATION
    // =========================================================================
    // Fatima (non-participant) attempts to inspect or update Amina's call
    const unauthorizedGet = await callsService.getCallSession(fatimaId, call1.id);
    if (unauthorizedGet.success) {
      return { name, passed: false, error: 'Anti-IDOR failure: non-participant accessed private call session' };
    }

    const unauthorizedUpdate = store.updateCallStatus(call1.id, fatimaId, CallStatus.ACCEPTED);
    if (unauthorizedUpdate.success) {
      return { name, passed: false, error: 'Anti-IDOR failure: non-participant modified call status' };
    }

    // =========================================================================
    // 4. AUTHORITATIVE STATE MACHINE ENFORCEMENT
    // =========================================================================
    // Attempt illegal transition: INITIATING -> CONNECTED without ACCEPTED
    const illegalTransition = store.updateCallStatus(call1.id, aminaId, CallStatus.CONNECTED);
    if (illegalTransition.success) {
      return { name, passed: false, error: 'State machine failure: allowed skipping ACCEPTED state to CONNECTED' };
    }

    // Valid transition 1: Recipient rings
    const ringRes = await callsService.respondToCall(abubakarId, call1.id, 'ringing');
    if (!ringRes.success || ringRes.call?.status !== CallStatus.RINGING) {
      return { name, passed: false, error: `Failed transitioning to RINGING: ${ringRes.error}` };
    }

    // Valid transition 2: Recipient accepts
    const acceptRes = await callsService.respondToCall(abubakarId, call1.id, 'accept', 'device_abubakar_mobile');
    if (!acceptRes.success) {
      return { name, passed: false, error: `Failed accepting call: ${acceptRes.error}` };
    }

    // Valid transition 3: WebRTC connection established -> CONNECTED
    const connectRes = await callsService.markConnected(aminaId, call1.id);
    if (!connectRes.success || connectRes.call?.status !== CallStatus.CONNECTED) {
      return { name, passed: false, error: `Failed marking call as CONNECTED: ${connectRes.error}` };
    }

    if (!connectRes.call.answeredAt) {
      return { name, passed: false, error: 'Expected answeredAt timestamp upon connection' };
    }

    // =========================================================================
    // 5. WEBRTC SIGNALING RELAY & MEDIA CONTROLS
    // =========================================================================
    let signalRelayed = false;
    realtime.on('call:signal', (payload: any) => {
      if (payload.callId === call1.id && payload.signalType === 'offer') {
        signalRelayed = true;
      }
    });

    const relayRes = await callsService.relaySignal(aminaId, {
      callId: call1.id,
      targetUserId: abubakarId,
      signalType: 'offer',
      payload: { sdp: 'v=0\r\no=alice 2890844526...' },
    });

    if (!relayRes.success || !signalRelayed) {
      return { name, passed: false, error: `Signaling relay failed: ${relayRes.error}` };
    }

    // Attempt signaling relay to a non-participant must fail
    const invalidTargetRelay = await callsService.relaySignal(aminaId, {
      callId: call1.id,
      targetUserId: fatimaId,
      signalType: 'offer',
      payload: {},
    });
    if (invalidTargetRelay.success) {
      return { name, passed: false, error: 'Anti-IDOR failure: allowed signaling relay to non-participant' };
    }

    // Media mute & video toggle
    const mediaRes = await callsService.updateMediaState(aminaId, {
      callId: call1.id,
      isMuted: true,
      isVideoOff: true,
    });
    if (!mediaRes.success) {
      return { name, passed: false, error: `Failed to update participant media state: ${mediaRes.error}` };
    }

    // =========================================================================
    // 6. CALL TERMINATION & DURATION CALCULATION
    // =========================================================================
    const endRes = await callsService.endCall(abubakarId, call1.id, CallEndReason.NORMAL);
    if (!endRes.success || endRes.call?.status !== CallStatus.ENDED) {
      return { name, passed: false, error: `Failed ending call: ${endRes.error}` };
    }

    if (endRes.call.endedReason !== CallEndReason.NORMAL) {
      return { name, passed: false, error: 'Expected endedReason NORMAL on graceful hangup' };
    }

    // Cannot transition from terminal state ENDED to CONNECTED
    const postEndTransition = store.updateCallStatus(call1.id, aminaId, CallStatus.CONNECTED);
    if (postEndTransition.success) {
      return { name, passed: false, error: 'State machine failure: allowed resurrecting ended call session' };
    }

    // A supplied conversation must authorize both call participants.
    const unauthorizedConversationCall = await callsService.initiateCall(aminaId, {
      recipientId: zainabId,
      conversationId: call1.conversationId,
      type: CallType.AUDIO,
    });
    if (unauthorizedConversationCall.success) {
      return { name, passed: false, error: 'Call initiation allowed a recipient outside the conversation' };
    }

    // =========================================================================
    // 7. CALL CANCELLATION & MISSED CALL NOTIFICATION
    // =========================================================================
    // Amina calls Zainab, but cancels while still ringing
    const cancelCallRes = await callsService.initiateCall(aminaId, {
      recipientId: zainabId,
      type: CallType.VIDEO,
    });
    if (!cancelCallRes.success || !cancelCallRes.call) {
      return { name, passed: false, error: 'Failed to initiate video call for cancellation test' };
    }

    const cancelRes = await callsService.endCall(aminaId, cancelCallRes.call.id, CallEndReason.CANCELLED);
    if (!cancelRes.success || cancelRes.call?.status !== CallStatus.CANCELLED) {
      return { name, passed: false, error: 'Failed to cancel ringing call' };
    }

    // Verify Zainab received a Missed Call notification
    const zainabNotifs = notifService.getNotifications(zainabId);
    const missedNotif = zainabNotifs.notifications.find(
      (n) => n.type === NotificationType.CALL_MISSED && n.metadata?.callId === cancelCallRes.call?.id
    );
    if (!missedNotif) {
      return { name, passed: false, error: 'Expected Missed Call notification generated for recipient on caller cancel' };
    }

    const notificationCountAfterCancel = zainabNotifs.notifications.length;
    const duplicateCancelRes = await callsService.endCall(aminaId, cancelCallRes.call.id, CallEndReason.CANCELLED);
    if (duplicateCancelRes.success || notifService.getNotifications(zainabId).notifications.length !== notificationCountAfterCancel) {
      return { name, passed: false, error: 'Duplicate cancellation was not idempotent' };
    }

    // =========================================================================
    // 8. CALL TIMEOUT HANDLING
    // =========================================================================
    const timeoutCallRes = await callsService.initiateCall(aminaId, {
      recipientId: fatimaId,
      type: CallType.AUDIO,
    });
    if (!timeoutCallRes.success || !timeoutCallRes.call) {
      return { name, passed: false, error: 'Failed to initiate call for timeout test' };
    }

    await callsService.handleTimeout(timeoutCallRes.call.id);
    const postTimeoutSession = await callsService.getCallSession(aminaId, timeoutCallRes.call.id);
    if (postTimeoutSession.call?.status !== CallStatus.TIMEOUT) {
      return { name, passed: false, error: 'Expected call session status to be TIMEOUT after timeout handler' };
    }

    // =========================================================================
    // 9. BLOCKING ENFORCEMENT (CALL REJECTION)
    // =========================================================================
    // Amina blocks Fatima
    store.blockUser(aminaId, fatimaId);

    // Fatima attempts to call Amina
    const blockedCall = await callsService.initiateCall(fatimaId, {
      recipientId: aminaId,
      type: CallType.AUDIO,
    });
    if (blockedCall.success) {
      return { name, passed: false, error: 'Blocked user was able to initiate a call' };
    }

    // Unblock for cleanup
    store.unblockUser(aminaId, fatimaId);

    // =========================================================================
    // 10. WEBRTC CONFIGURATION & CONTROLLER ENDPOINTS
    // =========================================================================
    const controller = new CallsController(callsService);
    const sessionId = 'test-call-session-uuid';
    const now = new Date().toISOString();
    store.createSession({
      id: sessionId,
      userId: aminaId,
      deviceId: 'dev_test_calls',
      deviceName: 'Test Call Device',
      platform: DevicePlatform.WEB,
      ipAddress: '127.0.0.1',
      refreshTokenHash: 'dummy_hash',
      isRevoked: false,
      isActive: true,
      lastActiveAt: now,
      createdAt: now,
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    });

    const tokenAmina = CryptoService.generateToken({
      sub: aminaId,
      sessionId,
      role: UserRole.USER,
      deviceId: 'dev_test_calls',
      tokenType: 'access',
    });
    const authHeader = `Bearer ${tokenAmina}`;

    const configRes = await controller.getRtcConfig(authHeader);
    if (!configRes.success || !('data' in configRes) || !configRes.data.iceServers) {
      return { name, passed: false, error: 'CallsController failed to return valid RTC ICE configuration' };
    }

    const historyRes = await controller.getCallHistory(authHeader);
    if (!historyRes.success || !('data' in historyRes) || !Array.isArray(historyRes.data)) {
      return { name, passed: false, error: 'CallsController failed to return call history' };
    }

    // Controller validation failure on missing recipientId
    const invalidInit = await controller.initiateCall(authHeader, {} as any);
    if (invalidInit.success) {
      return { name, passed: false, error: 'CallsController failed to reject initiation with missing recipient' };
    }

    callsService.clearAllTimeouts();
    return { name, passed: true };
  } catch (err: any) {
    return { name, passed: false, error: err?.message || String(err) };
  }
}
