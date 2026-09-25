import { AuthStore } from '../auth/auth.store.ts';
import { RealtimeService } from '../realtime/realtime.service.ts';
import { NotificationsService } from '../notifications/notifications.service.ts';
import {
  CallSession,
  CallType,
  CallStatus,
  CallEndReason,
  CallHistoryItem,
  CallHistoryQueryDTO,
  InitiateCallDTO,
  SignalCallDTO,
  UpdateCallMediaDTO,
  CallRtcConfiguration,
  VoiceRoom,
  VoiceRoomParticipant,
  CreateVoiceRoomDTO,
  JoinVoiceRoomDTO,
  VoiceRoomMediaDTO,
  NotificationType,
  NotificationCategory,
  NotificationPriority,
} from '../../../../../packages/shared-types/src/index.ts';

/**
 * Authoritative Voice & Video Calling Service for ArewaLink 2.0 (Step 12)
 * Manages call lifecycle, signaling relay, multi-device routing, WebRTC configuration,
 * timeout handling, and notification integration.
 */
export class CallsService {
  private static instance: CallsService;
  private store: AuthStore;
  private realtime: RealtimeService;
  private notifications: NotificationsService;
  private timeouts: Map<string, NodeJS.Timeout> = new Map();

  constructor(
    store?: AuthStore,
    realtime?: RealtimeService,
    notifications?: NotificationsService
  ) {
    this.store = store || AuthStore.getInstance();
    this.realtime = realtime || RealtimeService.getInstance();
    this.notifications = notifications || NotificationsService.getInstance();
  }

  public static getInstance(): CallsService {
    if (!CallsService.instance) {
      CallsService.instance = new CallsService();
    }
    return CallsService.instance;
  }

  /**
   * Initiates a new voice or video call
   */
  public async initiateCall(
    callerId: string,
    dto: InitiateCallDTO
  ): Promise<{ success: boolean; call?: CallSession; error?: string; statusCode?: number }> {
    const result = this.store.createCallSession(
      callerId,
      dto.recipientId,
      dto.type,
      dto.conversationId
    );

    if (!result.success || !result.call) {
      return result;
    }

    const call = result.call;

    // Set 45-second call answer timeout
    this.scheduleTimeout(call.id);

    // Emit real-time incoming call to all recipient connected sockets/devices
    this.realtime.emitToUser(call.recipientId, 'call:incoming', {
      callId: call.id,
      conversationId: call.conversationId,
      caller: call.caller,
      type: call.type,
      createdAt: call.createdAt,
    });

    // Also dispatch notification alert for mobile/background/offline devices
    try {
      this.notifications.dispatchNotification({
        recipientId: call.recipientId,
        actorId: callerId,
        type: NotificationType.CALL_INCOMING,
        category: NotificationCategory.CALL,
        priority: NotificationPriority.CRITICAL,
        title: call.caller?.displayName || 'Incoming Call',
        body: `Incoming ${call.type === CallType.VIDEO ? 'video' : 'voice'} call`,
        metadata: {
          callId: call.id,
          conversationId: call.conversationId,
          callType: call.type,
          actorName: call.caller?.displayName,
          actorHandle: call.caller?.handle,
          actorAvatar: call.caller?.avatarUrl,
        },
        targetEntityReference: {
          entityType: 'call',
          entityId: call.id,
        },
      });
    } catch {
      // Non-blocking notification dispatch
    }

    return { success: true, call, statusCode: 201 };
  }

  /**
   * Authoritatively responds to a call: ringing, accept, decline, or busy
   */
  public async respondToCall(
    calleeId: string,
    callId: string,
    action: 'ringing' | 'accept' | 'decline' | 'busy',
    deviceId?: string
  ): Promise<{ success: boolean; call?: CallSession; error?: string; statusCode?: number }> {
    const sessionRes = this.store.getCallSession(callId, calleeId);
    if (!sessionRes.success || !sessionRes.call) {
      return sessionRes;
    }

    const call = sessionRes.call;

    if (call.recipientId !== calleeId) {
      return { success: false, error: 'Only the recipient can respond to this call', statusCode: 403 };
    }

    if (action === 'ringing') {
      if (call.status === CallStatus.INITIATING) {
        const updateRes = this.store.updateCallStatus(callId, calleeId, CallStatus.RINGING);
        if (updateRes.success) {
          this.realtime.emitToUser(call.callerId, 'call:ringing', {
            callId: call.id,
            conversationId: call.conversationId,
            calleeId,
          });
        }
        return updateRes;
      }
      return { success: true, call };
    }

    if (action === 'accept') {
      this.clearTimeout(callId);

      // Transition to ACCEPTED
      const acceptRes = this.store.updateCallStatus(callId, calleeId, CallStatus.ACCEPTED);
      if (!acceptRes.success) {
        return acceptRes;
      }

      // Multi-device sync: notify other devices of the callee to stop ringing
      this.realtime.emitToUser(calleeId, 'call:handled_on_other_device', {
        callId,
        action: 'accepted',
        handledByDeviceId: deviceId,
      });

      // Notify caller that call was accepted
      this.realtime.emitToUser(call.callerId, 'call:accepted', {
        callId: call.id,
        conversationId: call.conversationId,
        calleeId,
        deviceId,
      });

      // Automatically transition to CONNECTING
      const connectingRes = this.store.updateCallStatus(callId, calleeId, CallStatus.CONNECTING);
      this.realtime.emitToUser(call.callerId, 'call:connecting', {
        callId: call.id,
        conversationId: call.conversationId,
      });
      this.realtime.emitToUser(calleeId, 'call:connecting', {
        callId: call.id,
        conversationId: call.conversationId,
      });

      return connectingRes.success ? connectingRes : acceptRes;
    }

    if (action === 'decline') {
      this.clearTimeout(callId);

      const declineRes = this.store.updateCallStatus(callId, calleeId, CallStatus.DECLINED, {
        reason: CallEndReason.DECLINED,
      });

      if (!declineRes.success) {
        return declineRes;
      }

      // Multi-device sync: notify other devices of the callee to stop ringing
      this.realtime.emitToUser(calleeId, 'call:handled_on_other_device', {
        callId,
        action: 'declined',
        handledByDeviceId: deviceId,
      });

      // Notify caller that call was declined
      this.realtime.emitToUser(call.callerId, 'call:ended', {
        callId: call.id,
        conversationId: call.conversationId,
        endedBy: calleeId,
        reason: CallEndReason.DECLINED,
        durationSeconds: 0,
      });

      return declineRes;
    }

    if (action === 'busy') {
      this.clearTimeout(callId);

      const busyRes = this.store.updateCallStatus(callId, calleeId, CallStatus.BUSY, {
        reason: CallEndReason.BUSY,
      });

      if (!busyRes.success) {
        return busyRes;
      }

      this.realtime.emitToUser(call.callerId, 'call:busy', {
        callId: call.id,
        calleeId,
        reason: 'Callee is currently on another call',
      });

      return busyRes;
    }

    return { success: false, error: 'Invalid response action', statusCode: 400 };
  }

  /**
   * Marks call as connected once WebRTC peer connection is established
   */
  public async markConnected(
    userId: string,
    callId: string
  ): Promise<{ success: boolean; call?: CallSession; error?: string; statusCode?: number }> {
    const sessionRes = this.store.getCallSession(callId, userId);
    if (!sessionRes.success || !sessionRes.call) {
      return sessionRes;
    }

    const call = sessionRes.call;
    this.clearTimeout(callId);

    const updateRes = this.store.updateCallStatus(callId, userId, CallStatus.CONNECTED);
    if (!updateRes.success || !updateRes.call) {
      return updateRes;
    }

    const connectedCall = updateRes.call;

    // Notify both parties of CONNECTED state
    const payload = {
      callId: connectedCall.id,
      conversationId: connectedCall.conversationId,
      answeredAt: connectedCall.answeredAt || new Date().toISOString(),
    };
    this.realtime.emitToUser(connectedCall.callerId, 'call:connected', payload);
    this.realtime.emitToUser(connectedCall.recipientId, 'call:connected', payload);

    return { success: true, call: connectedCall };
  }

  /**
   * Authoritatively ends or cancels a call
   */
  public async endCall(
    userId: string,
    callId: string,
    reason?: CallEndReason
  ): Promise<{ success: boolean; call?: CallSession; error?: string; statusCode?: number }> {
    this.clearTimeout(callId);

    const sessionRes = this.store.getCallSession(callId, userId);
    if (!sessionRes.success || !sessionRes.call) {
      return sessionRes;
    }

    const call = sessionRes.call;
    const isCaller = call.callerId === userId;
    const peerId = isCaller ? call.recipientId : call.callerId;

    // Case 1: Caller cancels before call is answered
    if (
      isCaller &&
      (call.status === CallStatus.INITIATING || call.status === CallStatus.RINGING)
    ) {
      const cancelRes = this.store.updateCallStatus(callId, userId, CallStatus.CANCELLED, {
        reason: CallEndReason.CANCELLED,
      });

      if (!cancelRes.success || !cancelRes.call) {
        return cancelRes;
      }

      // Stop ringing on all recipient devices
      this.realtime.emitToUser(call.recipientId, 'call:handled_on_other_device', {
        callId,
        action: 'declined',
      });

      this.realtime.emitToUser(call.recipientId, 'call:ended', {
        callId: call.id,
        conversationId: call.conversationId,
        endedBy: userId,
        reason: CallEndReason.CANCELLED,
        durationSeconds: 0,
      });

      // Dispatch Missed Call alert for recipient
      try {
        this.notifications.dispatchNotification({
          recipientId: call.recipientId,
          actorId: call.callerId,
          type: NotificationType.CALL_MISSED,
          category: NotificationCategory.CALL,
          priority: NotificationPriority.HIGH,
          title: 'Missed Call',
          body: `Missed ${call.type === CallType.VIDEO ? 'video' : 'voice'} call from ${call.caller?.displayName || 'Caller'}`,
          metadata: {
            callId: call.id,
            conversationId: call.conversationId,
            callType: call.type,
            actorName: call.caller?.displayName,
            actorHandle: call.caller?.handle,
            actorAvatar: call.caller?.avatarUrl,
          },
          targetEntityReference: {
            entityType: 'call',
            entityId: call.id,
          },
        });
      } catch {
        // Non-blocking
      }

      return cancelRes;
    }

    // Case 2: Standard call end
    const targetStatus = CallStatus.ENDED;
    const finalReason = reason || CallEndReason.NORMAL;

    const endRes = this.store.updateCallStatus(callId, userId, targetStatus, {
      reason: finalReason,
    });

    if (!endRes.success || !endRes.call) {
      return endRes;
    }

    const endedCall = endRes.call;

    // Emit call:ended to peer
    this.realtime.emitToUser(peerId, 'call:ended', {
      callId: endedCall.id,
      conversationId: endedCall.conversationId,
      endedBy: userId,
      reason: finalReason,
      durationSeconds: endedCall.durationSeconds,
    });

    return { success: true, call: endedCall };
  }

  /**
   * Handles timeout when a call is not answered within the allowed timeframe
   */
  public async handleTimeout(callId: string): Promise<void> {
    this.clearTimeout(callId);

    const callRes = this.store.getCallSession(callId);
    if (!callRes.success || !callRes.call) return;

    const call = callRes.call;
    if (call.status !== CallStatus.INITIATING && call.status !== CallStatus.RINGING) {
      return;
    }

    // Authoritatively mark as TIMEOUT
    this.store.updateCallStatus(callId, call.callerId, CallStatus.TIMEOUT, {
      reason: CallEndReason.TIMEOUT,
    });

    // Notify caller and callee
    this.realtime.emitToUser(call.callerId, 'call:timeout', {
      callId,
      conversationId: call.conversationId,
    });
    this.realtime.emitToUser(call.callerId, 'call:ended', {
      callId,
      conversationId: call.conversationId,
      endedBy: 'system',
      reason: CallEndReason.TIMEOUT,
      durationSeconds: 0,
    });

    this.realtime.emitToUser(call.recipientId, 'call:handled_on_other_device', {
      callId,
      action: 'declined',
    });
    this.realtime.emitToUser(call.recipientId, 'call:ended', {
      callId,
      conversationId: call.conversationId,
      endedBy: 'system',
      reason: CallEndReason.TIMEOUT,
      durationSeconds: 0,
    });

    // Dispatch missed call notification to callee
    try {
      this.notifications.dispatchNotification({
        recipientId: call.recipientId,
        actorId: call.callerId,
        type: NotificationType.CALL_MISSED,
        category: NotificationCategory.CALL,
        priority: NotificationPriority.HIGH,
        title: 'Missed Call',
        body: `Missed ${call.type === CallType.VIDEO ? 'video' : 'voice'} call from ${call.caller?.displayName || 'Caller'}`,
        metadata: {
          callId: call.id,
          conversationId: call.conversationId,
          callType: call.type,
          actorName: call.caller?.displayName,
          actorHandle: call.caller?.handle,
          actorAvatar: call.caller?.avatarUrl,
        },
        targetEntityReference: {
          entityType: 'call',
          entityId: call.id,
        },
      });
    } catch {
      // Ignore notification failures
    }
  }

  /**
   * Secure WebRTC signaling relay (Offer, Answer, ICE Candidates)
   */
  public async relaySignal(
    senderId: string,
    dto: SignalCallDTO
  ): Promise<{ success: boolean; error?: string; statusCode?: number }> {
    const sessionRes = this.store.getCallSession(dto.callId, senderId);
    if (!sessionRes.success || !sessionRes.call) {
      return sessionRes;
    }

    const call = sessionRes.call;

    // Anti-IDOR: Target must be the other participant
    const expectedPeer = call.callerId === senderId ? call.recipientId : call.callerId;
    if (dto.targetUserId !== expectedPeer) {
      return { success: false, error: 'Target user is not a participant in this call', statusCode: 403 };
    }

    // Call must not be in terminal state
    const terminalStatuses = new Set([
      CallStatus.ENDED,
      CallStatus.DECLINED,
      CallStatus.MISSED,
      CallStatus.BUSY,
      CallStatus.CANCELLED,
      CallStatus.FAILED,
      CallStatus.TIMEOUT,
    ]);

    if (terminalStatuses.has(call.status)) {
      return { success: false, error: `Cannot relay signal on a terminated call: ${call.status}`, statusCode: 400 };
    }

    // Relay signal to target user socket(s)
    this.realtime.emitToUser(dto.targetUserId, 'call:signal', {
      callId: dto.callId,
      conversationId: call.conversationId,
      senderId,
      targetUserId: dto.targetUserId,
      signalType: dto.signalType,
      payload: dto.payload,
    });

    return { success: true };
  }

  /**
   * Updates audio/video media state and notifies peer
   */
  public async updateMediaState(
    userId: string,
    dto: UpdateCallMediaDTO
  ): Promise<{ success: boolean; error?: string; statusCode?: number }> {
    const sessionRes = this.store.getCallSession(dto.callId, userId);
    if (!sessionRes.success || !sessionRes.call) {
      return sessionRes;
    }

    const call = sessionRes.call;
    const updateRes = this.store.updateCallMediaState(dto.callId, userId, dto.isMuted, dto.isVideoOff);
    if (!updateRes.success) {
      return updateRes;
    }

    const peerId = call.callerId === userId ? call.recipientId : call.callerId;

    this.realtime.emitToUser(peerId, 'call:media_state', {
      callId: dto.callId,
      userId,
      isMuted: dto.isMuted,
      isVideoOff: dto.isVideoOff,
    });

    return { success: true };
  }

  /**
   * Retrieves call session details
   */
  public async getCallSession(
    userId: string,
    callId: string
  ): Promise<{ success: boolean; call?: CallSession; error?: string; statusCode?: number }> {
    return this.store.getCallSession(callId, userId);
  }

  public getActiveCallForUser(userId: string): CallSession | undefined {
    return this.store.getActiveCallForUser(userId);
  }

  /**
   * Retrieves user's call history
   */
  public async getCallHistory(
    userId: string,
    query?: CallHistoryQueryDTO
  ): Promise<{ success: boolean; calls: CallHistoryItem[]; total: number; statusCode?: number }> {
    return this.store.getCallHistory(userId, query);
  }

  /**
   * Returns WebRTC ICE/STUN/TURN configuration securely
   */
  public async getRtcConfig(
    _userId: string
  ): Promise<{ success: boolean; config: CallRtcConfiguration }> {
    const stunUrl = process.env.CALLING_STUN_SERVER_URL || 'stun:stun.l.google.com:19302';
    const turnUrl = process.env.CALLING_TURN_SERVER_URL;
    const turnUsername = process.env.CALLING_TURN_USERNAME;
    const turnCredential = process.env.CALLING_TURN_CREDENTIAL;

    const iceServers: CallRtcConfiguration['iceServers'] = [
      {
        urls: [stunUrl],
      },
    ];

    if (turnUrl) {
      iceServers.push({
        urls: [turnUrl],
        username: turnUsername,
        credential: turnCredential,
      });
    }

    return {
      success: true,
      config: {
        iceServers,
        iceTransportPolicy: 'all',
      },
    };
  }

  public createVoiceRoom(ownerId: string, dto: CreateVoiceRoomDTO): { success: boolean; room?: VoiceRoom; error?: string; statusCode?: number } {
    const result = this.store.createVoiceRoom(ownerId, dto);
    if (result.success && result.room) this.realtime.emitToUser(ownerId, 'voice-room:created', { room: this.publicRoom(result.room) });
    return result;
  }

  public getVoiceRoom(roomId: string, userId: string): { success: boolean; room?: VoiceRoom; error?: string; statusCode?: number } {
    return this.store.getVoiceRoom(roomId, userId);
  }

  public joinVoiceRoom(userId: string, roomId: string, dto: JoinVoiceRoomDTO): { success: boolean; room?: VoiceRoom; participant?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const result = this.store.joinVoiceRoom(roomId, userId, dto);
    if (result.success && result.room && result.participant) this.emitVoiceRoomEvent(roomId, 'voice-room:participant_joined', { participant: this.publicParticipant(result.participant) });
    return result;
  }

  public leaveVoiceRoom(userId: string, roomId: string, deviceId: string): { success: boolean; room?: VoiceRoom; error?: string; statusCode?: number } {
    const result = this.store.leaveVoiceRoom(roomId, userId, deviceId);
    if (result.success && result.room) this.emitVoiceRoomEvent(roomId, 'voice-room:participant_left', { userId });
    return result;
  }

  public updateVoiceRoomMedia(userId: string, dto: VoiceRoomMediaDTO): { success: boolean; participant?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const result = this.store.updateVoiceRoomMedia(userId, dto);
    if (result.success && result.participant) this.emitVoiceRoomEvent(dto.roomId, 'voice-room:participant_state_changed', { participant: this.publicParticipant(result.participant) });
    return result;
  }

  public muteVoiceRoomParticipant(actorId: string, roomId: string, targetUserId: string, isMuted: boolean): { success: boolean; participant?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const result = this.store.muteVoiceRoomParticipant(actorId, roomId, targetUserId, isMuted);
    if (result.success && result.participant) this.emitVoiceRoomEvent(roomId, 'voice-room:participant_muted', { participant: this.publicParticipant(result.participant) });
    return result;
  }

  public removeVoiceRoomParticipant(actorId: string, roomId: string, targetUserId: string): { success: boolean; participant?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const result = this.store.removeVoiceRoomParticipant(actorId, roomId, targetUserId);
    if (result.success && result.participant) this.emitVoiceRoomEvent(roomId, 'voice-room:participant_removed', { participant: this.publicParticipant(result.participant) });
    return result;
  }

  public assignVoiceRoomModerator(ownerId: string, roomId: string, targetUserId: string): { success: boolean; participant?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const result = this.store.assignVoiceRoomModerator(ownerId, roomId, targetUserId);
    if (result.success && result.participant) this.emitVoiceRoomEvent(roomId, 'voice-room:participant_state_changed', { participant: this.publicParticipant(result.participant) });
    return result;
  }

  public endVoiceRoom(ownerId: string, roomId: string): { success: boolean; room?: VoiceRoom; error?: string; statusCode?: number } {
    const result = this.store.endVoiceRoom(ownerId, roomId);
    if (result.success) this.emitVoiceRoomEvent(roomId, 'voice-room:ended', { roomId });
    return result;
  }

  private emitVoiceRoomEvent(roomId: string, event: string, payload: Record<string, unknown>): void {
    this.realtime.emitToAuthorizedRoom(`voice-room:${roomId}`, event, payload);
  }

  private publicParticipant(participant: VoiceRoomParticipant): Omit<VoiceRoomParticipant, 'deviceIds' | 'sessionIds'> {
    const { deviceIds, sessionIds, ...publicParticipant } = participant;
    return publicParticipant;
  }

  private publicRoom(room: VoiceRoom): VoiceRoom {
    return { ...room, participants: room.participants.map((participant) => this.publicParticipant(participant) as VoiceRoomParticipant) };
  }

  private scheduleTimeout(callId: string): void {
    this.clearTimeout(callId);
    const timeoutHandle = setTimeout(() => {
      this.handleTimeout(callId);
    }, 45000);

    // Unref so process is not held open in tests
    if (timeoutHandle && typeof timeoutHandle.unref === 'function') {
      timeoutHandle.unref();
    }

    this.timeouts.set(callId, timeoutHandle);
  }

  private clearTimeout(callId: string): void {
    const existing = this.timeouts.get(callId);
    if (existing) {
      clearTimeout(existing);
      this.timeouts.delete(callId);
    }
  }

  public clearAllTimeouts(): void {
    for (const handle of this.timeouts.values()) {
      clearTimeout(handle);
    }
    this.timeouts.clear();
  }
}
