import { randomUUID } from 'node:crypto';
import { PoolClient } from 'pg';
import { AuthStore } from '../auth/auth.store.ts';
import { RealtimeService } from '../realtime/realtime.service.ts';
import { NotificationsService } from '../notifications/notifications.service.ts';
import { getDatabasePool } from '../database/database.provider.ts';
import { PostgresCallRepository, CallRepositoryError } from './postgres-call.repository.ts';
import { PostgresVoiceRoomRepository, VoiceRoomRepositoryError } from './voice-room.repository.ts';
import { PostgresRealtimeEventJournalRepository, DurableJournalScopeType } from '../realtime/postgres-realtime-event-journal.repository.ts';
import { CanonicalRealtimeEvent } from '../realtime/realtime-event-history.ts';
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
  private callRepository: PostgresCallRepository;
  private voiceRoomRepository: PostgresVoiceRoomRepository;
  private journal: PostgresRealtimeEventJournalRepository;
  private timeouts: Map<string, NodeJS.Timeout> = new Map();

  constructor(
    store?: AuthStore,
    realtime?: RealtimeService,
    notifications?: NotificationsService,
    callRepository?: PostgresCallRepository,
    voiceRoomRepository?: PostgresVoiceRoomRepository,
    journal?: PostgresRealtimeEventJournalRepository,
  ) {
    this.store = store || AuthStore.getInstance();
    this.realtime = realtime || RealtimeService.getInstance();
    this.notifications = notifications || NotificationsService.getInstance();
    this.callRepository = callRepository || new PostgresCallRepository();
    this.voiceRoomRepository = voiceRoomRepository || new PostgresVoiceRoomRepository();
    this.journal = journal || new PostgresRealtimeEventJournalRepository();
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
    let call: CallSession;
    let event: CanonicalRealtimeEvent;
    try {
      ({ call, event } = await this.withTransaction(async (client) => {
        const createdCall = await this.callRepository.createCall(client, callerId, dto.recipientId, dto.type, dto.conversationId);
        const canonical = await this.appendCanonicalEvent(client, 'call:incoming', `call:${createdCall.id}`, 'call', createdCall.id, callerId, createdCall.recipientId, {
          callId: createdCall.id,
          conversationId: createdCall.conversationId,
          caller: createdCall.caller,
          type: createdCall.type,
          createdAt: createdCall.createdAt,
        });
        return { call: createdCall, event: canonical };
      }));
    } catch (error) {
      return this.failureResult(error);
    }

    this.scheduleTimeout(call.id);
    this.deliverCanonicalToUsers([call.recipientId], 'call:incoming', event);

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
    if (!['ringing', 'accept', 'decline', 'busy'].includes(action)) return { success: false, error: 'Invalid response action', statusCode: 400 };
    try {
      const result = await this.withTransaction(async (client) => {
        const current = await this.callRepository.getForUpdate(client, callId, calleeId);
        if (current.recipientId !== calleeId) throw new CallRepositoryError('Only the recipient can respond to this call', 403);
        if (action === 'ringing' && current.status !== CallStatus.INITIATING) return { call: current, events: [], handledAction: undefined };

        const events: Array<{ name: string; event: CanonicalRealtimeEvent; users: string[] }> = [];
        let updated = current;
        if (action === 'ringing') {
          updated = await this.callRepository.transitionCall(client, callId, calleeId, CallStatus.RINGING);
          events.push({ name: 'call:ringing', users: [current.callerId], event: await this.appendCanonicalEvent(client, 'call:ringing', `call:${callId}`, 'call', callId, calleeId, current.callerId, { callId, conversationId: current.conversationId, calleeId }) });
        } else if (action === 'accept') {
          updated = await this.callRepository.transitionCall(client, callId, calleeId, CallStatus.ACCEPTED);
          events.push({ name: 'call:accepted', users: [current.callerId], event: await this.appendCanonicalEvent(client, 'call:accepted', `call:${callId}`, 'call', callId, calleeId, current.callerId, { callId, conversationId: current.conversationId, calleeId, deviceId }) });
          updated = await this.callRepository.transitionCall(client, callId, calleeId, CallStatus.CONNECTING);
          events.push({ name: 'call:connecting', users: [current.callerId, calleeId], event: await this.appendCanonicalEvent(client, 'call:connecting', `call:${callId}`, 'call', callId, calleeId, null, { callId, conversationId: current.conversationId }) });
        } else if (action === 'decline') {
          updated = await this.callRepository.transitionCall(client, callId, calleeId, CallStatus.DECLINED, { reason: CallEndReason.DECLINED });
          events.push({ name: 'call:ended', users: [current.callerId], event: await this.appendCanonicalEvent(client, 'call:ended', `call:${callId}`, 'call', callId, calleeId, current.callerId, { callId, conversationId: current.conversationId, endedBy: calleeId, reason: CallEndReason.DECLINED, durationSeconds: 0 }) });
        } else {
          updated = await this.callRepository.transitionCall(client, callId, calleeId, CallStatus.BUSY, { reason: CallEndReason.BUSY });
          events.push({ name: 'call:busy', users: [current.callerId], event: await this.appendCanonicalEvent(client, 'call:busy', `call:${callId}`, 'call', callId, calleeId, current.callerId, { callId, calleeId, reason: 'Callee is currently on another call' }) });
        }
        return { call: updated, events, handledAction: action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : undefined };
      });

      if (action !== 'ringing' || result.events.length > 0) this.clearTimeout(callId);
      if (result.handledAction) this.realtime.emitToUser(calleeId, 'call:handled_on_other_device', { callId, action: result.handledAction, handledByDeviceId: deviceId });
      for (const item of result.events) this.deliverCanonicalToUsers(item.users, item.name, item.event);
      return { success: true, call: result.call };
    } catch (error) {
      return this.failureResult(error);
    }
  }

  /**
   * Marks call as connected once WebRTC peer connection is established
   */
  public async markConnected(
    userId: string,
    callId: string
  ): Promise<{ success: boolean; call?: CallSession; error?: string; statusCode?: number }> {
    try {
      const result = await this.withTransaction(async (client) => {
        const current = await this.callRepository.getForUpdate(client, callId, userId);
        const call = await this.callRepository.transitionCall(client, callId, userId, CallStatus.CONNECTED);
        const event = await this.appendCanonicalEvent(client, 'call:connected', `call:${callId}`, 'call', callId, userId, null, {
          callId: call.id, conversationId: call.conversationId, answeredAt: call.answeredAt || new Date().toISOString(),
        });
        return { current, call, event };
      });
      this.clearTimeout(callId);
      this.deliverCanonicalToUsers([result.call.callerId, result.call.recipientId], 'call:connected', result.event);
      return { success: true, call: result.call };
    } catch (error) {
      return this.failureResult(error);
    }
  }

  /**
   * Authoritatively ends or cancels a call
   */
  public async endCall(
    userId: string,
    callId: string,
    reason?: CallEndReason
  ): Promise<{ success: boolean; call?: CallSession; error?: string; statusCode?: number }> {
    try {
      const result = await this.withTransaction(async (client) => {
        const current = await this.callRepository.getForUpdate(client, callId, userId);
        const isCaller = current.callerId === userId;
        const cancelled = isCaller && [CallStatus.INITIATING, CallStatus.RINGING].includes(current.status);
        const finalReason = cancelled ? CallEndReason.CANCELLED : reason || CallEndReason.NORMAL;
        const endedCall = await this.callRepository.transitionCall(client, callId, userId,
          cancelled ? CallStatus.CANCELLED : CallStatus.ENDED, { reason: finalReason });
        const peerId = isCaller ? current.recipientId : current.callerId;
        const event = await this.appendCanonicalEvent(client, 'call:ended', `call:${callId}`, 'call', callId, userId, peerId, {
          callId: endedCall.id,
          conversationId: endedCall.conversationId,
          endedBy: userId,
          reason: finalReason,
          durationSeconds: endedCall.durationSeconds,
        });
        return { call: endedCall, event, peerId, cancelled };
      });
      this.clearTimeout(callId);
      if (result.cancelled) this.realtime.emitToUser(result.call.recipientId, 'call:handled_on_other_device', { callId, action: 'declined' });
      this.deliverCanonicalToUsers([result.peerId], 'call:ended', result.event);
      if (result.cancelled) this.dispatchMissedCallNotification(result.call);
      return { success: true, call: result.call };
    } catch (error) {
      return this.failureResult(error);
    }
  }

  /**
   * Handles timeout when a call is not answered within the allowed timeframe
   */
  public async handleTimeout(callId: string): Promise<void> {
    this.clearTimeout(callId);
    try {
      const result = await this.withTransaction(async (client) => {
        const current = await this.callRepository.getForSystemUpdate(client, callId);
        if (![CallStatus.INITIATING, CallStatus.RINGING].includes(current.status)) return undefined;
        const call = await this.callRepository.transitionCall(client, callId, current.callerId, CallStatus.TIMEOUT, { reason: CallEndReason.TIMEOUT });
        const timeoutEvent = await this.appendCanonicalEvent(client, 'call:timeout', `call:${callId}`, 'call', callId, null, call.recipientId, { callId, conversationId: call.conversationId });
        return { call, timeoutEvent };
      });
      if (!result) return;
      this.deliverCanonicalToUsers([result.call.callerId, result.call.recipientId], 'call:timeout', result.timeoutEvent);
      this.realtime.emitToUser(result.call.recipientId, 'call:handled_on_other_device', { callId, action: 'declined' });
      this.dispatchMissedCallNotification(result.call);
    } catch (error) {
      console.error('Durable call timeout failed:', error);
    }
  }

  /**
   * Secure WebRTC signaling relay (Offer, Answer, ICE Candidates)
   */
  public async relaySignal(
    senderId: string,
    dto: SignalCallDTO
  ): Promise<{ success: boolean; error?: string; statusCode?: number }> {
    let call: CallSession;
    try {
      const result = await this.callRepository.getForUser(dto.callId, senderId);
      if (!result) return { success: false, error: 'Call session not found', statusCode: 404 };
      call = result;
    } catch (error) {
      return this.failureResult(error);
    }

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
    try {
      const call = await this.withTransaction(async (client) => {
        const current = await this.callRepository.getForUpdate(client, dto.callId, userId);
        await this.callRepository.updateParticipantMedia(client, dto.callId, userId, dto.isMuted, dto.isVideoOff);
        return current;
      });
      const peerId = call.callerId === userId ? call.recipientId : call.callerId;
      this.realtime.emitToUser(peerId, 'call:media_state', { callId: dto.callId, userId, isMuted: dto.isMuted, isVideoOff: dto.isVideoOff });
      return { success: true };
    } catch (error) {
      return this.failureResult(error);
    }
  }

  /**
   * Retrieves call session details
   */
  public async getCallSession(
    userId: string,
    callId: string
  ): Promise<{ success: boolean; call?: CallSession; error?: string; statusCode?: number }> {
    try {
      const call = await this.callRepository.getForUser(callId, userId);
      return call ? { success: true, call } : { success: false, error: 'Call session not found', statusCode: 404 };
    } catch (error) {
      return this.failureResult(error);
    }
  }

  public async getActiveCallForUser(userId: string): Promise<CallSession | undefined> {
    return this.callRepository.getActiveForUser(userId);
  }

  /**
   * Retrieves user's call history
   */
  public async getCallHistory(
    userId: string,
    query?: CallHistoryQueryDTO
  ): Promise<{ success: boolean; calls: CallHistoryItem[]; total: number; statusCode?: number }> {
    try {
      const result = await this.callRepository.getHistory(userId, query);
      return { success: true, ...result };
    } catch (error) {
      return { success: false, calls: [], total: 0, ...this.errorFields(error) };
    }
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

  public async createVoiceRoom(ownerId: string, dto: CreateVoiceRoomDTO): Promise<{ success: boolean; room?: VoiceRoom; error?: string; statusCode?: number }> {
    try {
      const result = await this.withTransaction(async (client) => {
        const room = await this.voiceRoomRepository.create(client, ownerId, dto);
        const payload = { roomId: room.id, room: this.publicRoom(room) };
        const event = await this.appendCanonicalEvent(client, 'voice-room:created', `voice-room:${room.id}`, 'voice_room', room.id, ownerId, null, payload);
        return { room, event };
      });
      this.deliverCanonicalToUsers([ownerId], 'voice-room:created', result.event);
      return { success: true, room: result.room, statusCode: 201 };
    } catch (error) {
      return this.failureResult(error);
    }
  }

  public async getVoiceRoom(roomId: string, userId: string): Promise<{ success: boolean; room?: VoiceRoom; error?: string; statusCode?: number }> {
    try {
      const room = await this.voiceRoomRepository.get(roomId, userId);
      return room ? { success: true, room, statusCode: 200 } : { success: false, error: 'Voice room not found or unavailable', statusCode: 404 };
    } catch (error) {
      return this.failureResult(error);
    }
  }

  public async joinVoiceRoom(userId: string, roomId: string, dto: JoinVoiceRoomDTO): Promise<{ success: boolean; room?: VoiceRoom; participant?: VoiceRoomParticipant; error?: string; statusCode?: number }> {
    try {
      const result = await this.withTransaction(async (client) => {
        const mutation = await this.voiceRoomRepository.join(client, roomId, userId, dto);
        if (!mutation.changed) return { mutation };
        const payload = { roomId, participant: this.publicParticipant(mutation.participant!) };
        const event = await this.appendCanonicalEvent(client, mutation.eventType, `voice-room:${roomId}`, 'voice_room', roomId, userId, null, payload);
        return { mutation, event };
      });
      if (result.event) this.deliverCanonicalToRoom(`voice-room:${roomId}`, result.mutation.eventType, result.event);
      return { success: true, room: result.mutation.room, participant: result.mutation.participant, statusCode: 200 };
    } catch (error) {
      return this.failureResult(error);
    }
  }

  public async leaveVoiceRoom(userId: string, roomId: string, deviceId: string): Promise<{ success: boolean; room?: VoiceRoom; error?: string; statusCode?: number }> {
    try {
      const result = await this.withTransaction(async (client) => {
        const mutation = await this.voiceRoomRepository.leave(client, roomId, userId, deviceId);
        const payload = { roomId, userId, participant: this.publicParticipant(mutation.participant!) };
        const event = await this.appendCanonicalEvent(client, mutation.eventType, `voice-room:${roomId}`, 'voice_room', roomId, userId, null, payload);
        return { mutation, event };
      });
      this.deliverCanonicalToRoom(`voice-room:${roomId}`, result.mutation.eventType, result.event);
      return { success: true, room: result.mutation.room, statusCode: 200 };
    } catch (error) {
      return this.failureResult(error);
    }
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

  public async endVoiceRoom(ownerId: string, roomId: string): Promise<{ success: boolean; room?: VoiceRoom; error?: string; statusCode?: number }> {
    try {
      const result = await this.withTransaction(async (client) => {
        const mutation = await this.voiceRoomRepository.end(client, roomId, ownerId);
        const event = await this.appendCanonicalEvent(client, 'voice-room:ended', `voice-room:${roomId}`, 'voice_room', roomId, ownerId, null, { roomId });
        return { mutation, event };
      });
      this.deliverCanonicalToRoom(`voice-room:${roomId}`, 'voice-room:ended', result.event);
      return { success: true, room: result.mutation.room, statusCode: 200 };
    } catch (error) {
      return this.failureResult(error);
    }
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
      void this.handleTimeout(callId);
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

  private async withTransaction<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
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

  private async appendCanonicalEvent(
    client: PoolClient,
    internalEventType: string,
    streamId: string,
    scopeType: DurableJournalScopeType,
    scopeId: string,
    actorUserId: string | null,
    targetAccountId: string | null,
    payload: Record<string, unknown>,
  ): Promise<CanonicalRealtimeEvent> {
    const record = await this.journal.appendEvent({
      eventId: randomUUID(),
      streamId,
      eventType: toRealtimeEventType(internalEventType),
      actorUserId,
      targetAccountId,
      scopeType,
      scopeId,
      payload,
    }, client);
    if (record.sequence > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error('Durable realtime sequence exceeds the safe WebSocket number range.');
    }
    return {
      eventId: record.eventId,
      eventType: toRealtimeEventType(internalEventType) as CanonicalRealtimeEvent['eventType'],
      occurredAt: record.occurredAt,
      streamId: record.streamId as CanonicalRealtimeEvent['streamId'],
      sequence: Number(record.sequence),
      payload,
    };
  }

  private deliverCanonicalToUsers(userIds: string[], internalEventType: string, event: CanonicalRealtimeEvent): void {
    try {
      this.realtime.deliverCanonicalToUsers(userIds, internalEventType, event);
    } catch (error) {
      console.error('Post-commit realtime delivery failed:', error);
    }
  }

  private deliverCanonicalToRoom(roomId: string, internalEventType: string, event: CanonicalRealtimeEvent): void {
    try {
      this.realtime.deliverCanonicalToRoom(roomId, internalEventType, event);
    } catch (error) {
      console.error('Post-commit realtime delivery failed:', error);
    }
  }

  private errorFields(error: unknown): { error: string; statusCode: number } {
    if (error instanceof CallRepositoryError || error instanceof VoiceRoomRepositoryError) {
      return { error: error.message, statusCode: error.statusCode };
    }
    return { error: error instanceof Error ? error.message : String(error), statusCode: 500 };
  }

  private failureResult(error: unknown) {
    return { success: false, ...this.errorFields(error) };
  }

  private dispatchMissedCallNotification(call: CallSession): void {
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
        targetEntityReference: { entityType: 'call', entityId: call.id },
      });
    } catch {
      // Notifications are a best-effort side effect after commit.
    }
  }
}

function toRealtimeEventType(internalEventType: string): string {
  switch (internalEventType) {
    case 'voice-room:created': return 'room:state';
    case 'voice-room:participant_joined':
    case 'voice-room:participant_state_changed': return 'room:participant-updated';
    case 'voice-room:participant_left': return 'room:left';
    case 'voice-room:ended': return 'room:terminated';
    default: return internalEventType;
  }
}
