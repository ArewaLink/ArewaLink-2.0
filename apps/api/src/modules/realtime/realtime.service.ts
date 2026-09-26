import { AuthStore } from '../auth/auth.store.ts';
import {
  Message,
  Conversation,
  PresenceStatus,
  MessageStatus,
  RealtimeMessageReceivedEvent,
  RealtimeConversationCreatedEvent,
  RealtimeTypingIndicatorEvent,
  RealtimePresenceUpdateEvent,
  RealtimeMessageStatusUpdateEvent,
  RealtimeMessageBatchStatusUpdateEvent,
  RealtimeSyncResponsePayload,
  RealtimeMessageUpdatedEvent,
  RealtimeMessageDeletedEvent,
  RealtimeMessagePinEvent,
  RealtimeMessageExpiredEvent,
  RealtimeMessageReactionEvent,
  RealtimeMessageForwardedEvent,
  MessageReaction,
  PresenceHeartbeatPayload,
  PresenceHeartbeatResult,
  PresenceSubscriptionResult,
  PresenceState,
} from '../../../../../packages/shared-types/src/index.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { InMemoryPresenceRepository, PresenceRepository, PostgresPresenceRepository } from './presence.repository.ts';
import { AbuseControlService, ABUSE_POLICIES } from '../abuse/abuse.service.ts';
import { CanonicalRealtimeEvent, RealtimeEventHistory } from './realtime-event-history.ts';
import { PostgresVoiceRoomRepository } from '../calls/voice-room.repository.ts';

export interface ConnectedClient {
  socketId: string;
  userId: string;
  subscribedRooms: Set<string>;
  connectedAt: string;
  sessionId: string;
  deviceId: string;
  lastActivityAt: number;
  presenceSubscriptions: Set<string>;
  liveLocationSubscriptions: Set<string>;
}

export interface TypingState {
  conversationId: string;
  userId: string;
  socketId: string;
  expiresAt: number;
  timer?: NodeJS.Timeout;
}

/**
 * Realtime Gateway & WebSocket Event Broker
 * Supports authenticated room subscriptions, authorized message broadcast,
 * multi-device presence tracking with privacy enforcement, debounced typing indicators,
 * message delivery/read receipts, and reconnection state synchronization.
 */
export class RealtimeService {
  private static instance: RealtimeService;
  private clients: Map<string, ConnectedClient> = new Map(); // socketId -> client
  private userToSockets: Map<string, Set<string>> = new Map(); // userId -> Set<socketId>
  private roomSubscriptions: Map<string, Set<string>> = new Map(); // roomId -> Set<socketId>
  private eventListeners: Map<string, Set<(payload: any) => void>> = new Map();
  private presenceState: Map<string, PresenceState> = new Map();
  private typingIndicators: Map<string, TypingState> = new Map(); // "convId:userId" -> TypingState
  private store: AuthStore;
  private presenceRepository: PresenceRepository;
  private voiceRoomRepository?: PostgresVoiceRoomRepository;
  private readonly eventHistory: RealtimeEventHistory;
  private readonly replayMetadata = new WeakMap<object, CanonicalRealtimeEvent>();
  private abuse = new AbuseControlService();
  private readonly heartbeatIntervalMs = 30000;
  private readonly staleAfterMs = 90000;
  private readonly minimumHeartbeatIntervalMs = 5000;
  private readonly staleSweepInterval: NodeJS.Timeout;

  constructor(store?: AuthStore, presenceRepository?: PresenceRepository, eventHistory: RealtimeEventHistory = new RealtimeEventHistory(), voiceRoomRepository?: PostgresVoiceRoomRepository) {
    this.store = store || AuthStore.getInstance();
    this.presenceRepository = presenceRepository || (
      process.env.PRESENCE_REPOSITORY === 'postgres'
        ? new PostgresPresenceRepository()
        : new InMemoryPresenceRepository()
    );
    this.eventHistory = eventHistory;
    this.voiceRoomRepository = voiceRoomRepository;
    this.staleSweepInterval = setInterval(() => this.expireStaleConnections(), this.heartbeatIntervalMs);
    this.staleSweepInterval.unref?.();
  }

  public static getInstance(): RealtimeService {
    if (!this.instance) {
      this.instance = new RealtimeService();
    }
    return this.instance;
  }

  // ============================================================================
  // EVENT SUBSCRIPTION & DISPATCH ARCHITECTURE
  // ============================================================================

  public on(event: string, callback: (payload: any) => void): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event)!.add(callback);
  }

  public off(event: string, callback: (payload: any) => void): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.delete(callback);
    }
  }

  public emit(event: string, payload: any): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      for (const listener of listeners) {
        try {
          listener(payload);
        } catch (err) {
          console.error(`Error in realtime listener for ${event}:`, err);
        }
      }
    }
  }

  public emitToSocket(socketId: string, event: string, payload: any): void {
    const ownsReplayMetadata = this.prepareReplayMetadata(event, payload);
    this.emit(`socket:${socketId}:${event}`, payload);
    this.emit(event, { ...payload, targetSocketId: socketId });
    if (ownsReplayMetadata) this.replayMetadata.delete(payload);
  }

  public emitToRoom(roomId: string, event: string, payload: any, excludeSocketId?: string): void {
    const ownsReplayMetadata = this.prepareReplayMetadata(event, payload);
    const sockets = this.roomSubscriptions.get(roomId);
    if (sockets) {
      for (const sId of sockets) {
        if (sId !== excludeSocketId) {
          this.emitToSocket(sId, event, payload);
        }
      }
    }
    this.emit(event, { ...payload, roomId, excludeSocketId });
    if (ownsReplayMetadata) this.replayMetadata.delete(payload);
  }

  public emitToUser(userId: string, event: string, payload: any): void {
    const ownsReplayMetadata = this.prepareReplayMetadata(event, payload);
    const sockets = this.userToSockets.get(userId);
    if (sockets) {
      for (const sId of sockets) {
        this.emitToSocket(sId, event, payload);
      }
    }
    this.emit(event, { ...payload, targetUserId: userId });
    this.emit(`user:${userId}:${event}`, payload);
    if (ownsReplayMetadata) this.replayMetadata.delete(payload);
  }

  public deliverCanonicalToUsers(userIds: string[], event: string, canonical: CanonicalRealtimeEvent): void {
    const payload = canonical.payload;
    this.replayMetadata.set(payload, canonical);
    for (const userId of new Set(userIds)) {
      const sockets = this.userToSockets.get(userId);
      if (sockets) {
        for (const socketId of sockets) this.emit(`socket:${socketId}:${event}`, payload);
      }
      this.emit(event, { ...payload, targetUserId: userId });
      this.emit(`user:${userId}:${event}`, payload);
    }
    this.replayMetadata.delete(payload);
  }

  public deliverCanonicalToRoom(roomKey: string, event: string, canonical: CanonicalRealtimeEvent): void {
    const payload = canonical.payload;
    this.replayMetadata.set(payload, canonical);
    const sockets = this.roomSubscriptions.get(roomKey);
    if (sockets) {
      for (const socketId of sockets) this.emit(`socket:${socketId}:${event}`, payload);
    }
    this.emit(event, { ...payload, roomId: roomKey.slice('voice-room:'.length) });
    this.replayMetadata.delete(payload);
  }

  // ============================================================================
  // CONNECTION & MULTI-DEVICE PRESENCE MANAGEMENT
  // ============================================================================

  /**
   * Authenticates and registers a connected WebSocket client.
   * Multi-device aware: First connection sets user ONLINE and broadcasts presence.
   */
  public handleConnection(socketId: string, authHeader?: string): { success: boolean; userId?: string; error?: string } {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return { success: false, error: auth.error?.error?.message || 'Authentication required' };
    }

    const userId = auth.user.userId;
    const now = new Date().toISOString();

    if (this.clients.has(socketId)) this.handleDisconnect(socketId);

    const client: ConnectedClient = {
      socketId,
      userId,
      sessionId: auth.user.sessionId,
      deviceId: auth.user.deviceId,
      subscribedRooms: new Set([`user:${userId}`]),
      connectedAt: now,
      lastActivityAt: Date.now(),
      presenceSubscriptions: new Set(),
      liveLocationSubscriptions: new Set(),
    };

    this.clients.set(socketId, client);

    const isFirstConnection = !this.userToSockets.has(userId) || this.userToSockets.get(userId)!.size === 0;

    if (!this.userToSockets.has(userId)) {
      this.userToSockets.set(userId, new Set());
    }
    this.userToSockets.get(userId)!.add(socketId);

    // Auto-join personal user room
    this.joinRoomInternal(`user:${userId}`, socketId);

    // If first connection for this user across all devices, transition to ONLINE
    if (isFirstConnection) {
      this.presenceState.set(userId, {
        userId,
        status: PresenceStatus.ONLINE,
        lastSeenAt: now,
        authoritativeAt: now,
      });

      this.broadcastPresenceChange(userId, PresenceStatus.ONLINE, now);
    }

    return { success: true, userId };
  }

  /**
   * Cleans up disconnected client socket.
   * Multi-device aware: User only transitions to OFFLINE when ALL their devices disconnect.
   */
  public handleDisconnect(socketId: string, authoritativeTimestamp?: string): void {
    const client = this.clients.get(socketId);
    if (!client) return;

    const userId = client.userId;
    const now = authoritativeTimestamp || new Date().toISOString();

    // Clear any active typing indicators initiated by this socket
    for (const [key, state] of this.typingIndicators.entries()) {
      if (state.socketId === socketId) {
        if (state.timer) clearTimeout(state.timer);
        this.typingIndicators.delete(key);
        this.emitToRoom(
          `conversation:${state.conversationId}`,
          'typing:indicator',
          {
            conversationId: state.conversationId,
            userId,
            isTyping: false,
          } as RealtimeTypingIndicatorEvent
        );
      }
    }

    for (const roomId of client.subscribedRooms) {
      this.leaveRoomInternal(roomId, socketId);
    }

    const userSockets = this.userToSockets.get(userId);
    if (userSockets) {
      userSockets.delete(socketId);
      if (userSockets.size === 0) {
        this.userToSockets.delete(userId);

        // All devices for this user have disconnected -> transition to OFFLINE
        this.presenceState.set(userId, {
          userId,
          status: PresenceStatus.OFFLINE,
          lastSeenAt: now,
          authoritativeAt: now,
        });

        this.broadcastPresenceChange(userId, PresenceStatus.OFFLINE, now);
        void this.presenceRepository.persistLastSeen(userId, now);
      }
    }

    this.clients.delete(socketId);
  }

  public handleHeartbeat(
    socketId: string,
    payload: PresenceHeartbeatPayload,
    nowMs: number = Date.now()
  ): PresenceHeartbeatResult {
    const client = this.clients.get(socketId);
    const serverTime = new Date(nowMs).toISOString();
    const session = payload.sessionId ? this.store.findSessionById(payload.sessionId) : undefined;
    if (!client || !session || session.isRevoked || new Date(session.expiresAt).getTime() <= nowMs || client.sessionId !== payload.sessionId || client.deviceId !== payload.deviceId) {
      if (client && client.sessionId === payload.sessionId) this.handleDisconnect(socketId, serverTime);
      return { accepted: false, serverTime, nextHeartbeatAfterMs: this.heartbeatIntervalMs, staleAfterMs: this.staleAfterMs, reason: 'session_invalid' };
    }
    if (nowMs - client.lastActivityAt < this.minimumHeartbeatIntervalMs) {
      return { accepted: false, serverTime, nextHeartbeatAfterMs: this.heartbeatIntervalMs, staleAfterMs: this.staleAfterMs, reason: 'rate_limited' };
    }
    const abuseLimit = this.abuse.check(ABUSE_POLICIES.realtimeHeartbeat, { sessionId: client.sessionId }, nowMs);
    if (!abuseLimit.allowed) return { accepted: false, serverTime, nextHeartbeatAfterMs: this.heartbeatIntervalMs, staleAfterMs: this.staleAfterMs, reason: 'rate_limited' };
    client.lastActivityAt = nowMs;
    return { accepted: true, serverTime, nextHeartbeatAfterMs: this.heartbeatIntervalMs, staleAfterMs: this.staleAfterMs };
  }

  public expireStaleConnections(nowMs: number = Date.now()): string[] {
    const expired: string[] = [];
    for (const [socketId, client] of this.clients.entries()) {
      if (nowMs - client.lastActivityAt >= this.staleAfterMs) {
        expired.push(socketId);
        this.handleDisconnect(socketId, new Date(nowMs).toISOString());
      }
    }
    return expired;
  }

  public subscribeToPresence(socketId: string, targetUserId: string): PresenceSubscriptionResult {
    const client = this.clients.get(socketId);
    if (!client) return { success: false, statusCode: 401, error: 'Socket not authenticated' };
    if (!this.store.canViewPresence(targetUserId, client.userId)) {
      return { success: false, statusCode: 403, error: 'Forbidden: Presence is not visible to this user' };
    }
    client.presenceSubscriptions.add(targetUserId);
    const presence = this.getUserPresence(targetUserId, client.userId);
    this.emitToSocket(socketId, 'presence:update', { userId: targetUserId, ...presence });
    return { success: true, statusCode: 200, presence: { userId: targetUserId, ...presence } };
  }

  public unsubscribeFromPresence(socketId: string, targetUserId: string): { success: boolean } {
    this.clients.get(socketId)?.presenceSubscriptions.delete(targetUserId);
    return { success: true };
  }

  public subscribeToChannelRoom(socketId: string, channelId: string): { success: boolean; statusCode?: number; error?: string } {
    const client = this.clients.get(socketId);
    if (!client) return { success: false, statusCode: 401, error: 'Socket not authenticated' };
    if (!this.store.getChannelSubscription(channelId, client.userId)) return { success: false, statusCode: 403, error: 'Active channel subscription required' };
    const roomId = `channel:${channelId}`;
    if (client) {
      client.subscribedRooms.add(roomId);
      this.joinRoomInternal(roomId, socketId);
    }
    return { success: true, statusCode: 200 };
  }

  public unsubscribeFromChannelRoom(socketId: string, channelId: string): { success: boolean } {
    const client = this.clients.get(socketId);
    if (client) {
      client.subscribedRooms.delete(`channel:${channelId}`);
      this.leaveRoomInternal(`channel:${channelId}`, socketId);
    }
    return { success: true };
  }

  public subscribeToCommunityRoom(socketId: string, communityId: string, authorizedMember: boolean): { success: boolean; statusCode?: number; error?: string } {
    const client = this.clients.get(socketId);
    if (!client) return { success: false, statusCode: 401, error: 'Socket not authenticated' };
    if (!authorizedMember) return { success: false, statusCode: 403, error: 'Active community membership required' };
    const room = `community:${communityId}`;
    client.subscribedRooms.add(room);
    this.joinRoomInternal(room, socketId);
    return { success: true, statusCode: 200 };
  }

  public unsubscribeFromCommunityRoom(socketId: string, communityId: string): { success: boolean } {
    const client = this.clients.get(socketId);
    if (client) {
      client.subscribedRooms.delete(`community:${communityId}`);
      this.leaveRoomInternal(`community:${communityId}`, socketId);
    }
    return { success: true };
  }

  public async broadcastChannelPublication(
    channelId: string,
    publication: any,
    isAuthorizedSubscriber: (accountId: string) => boolean | Promise<boolean>
  ): Promise<void> {
    const event = { channelId, publication };
    for (const client of this.clients.values()) {
      if (client.subscribedRooms.has(`channel:${channelId}`) && await isAuthorizedSubscriber(client.userId)) {
        this.emitToSocket(client.socketId, 'channel:publication.created', event);
      }
    }
    this.emit('channel:publication.created', event);
  }

  /**
   * Broadcasts presence change to interested users with strict Step 04 Privacy filtering.
   */
  private broadcastPresenceChange(userId: string, status: PresenceStatus, lastSeenAt: string): void {
    // Collect contacts and conversation participants
    const candidateUserIds = new Set<string>();

    const userConversations = this.store.getUserConversations(userId);
    for (const conv of userConversations) {
      const members = this.store.getConversationMembers(conv.id);
      for (const m of members) {
        if (m.userId !== userId) {
          candidateUserIds.add(m.userId);
        }
      }
    }

    // Broadcast to each candidate user according to privacy rules
    for (const observerId of candidateUserIds) {
      if (!this.store.canViewPresence(userId, observerId)) continue;
      const filtered = this.store.getUserPresenceFiltered(userId, observerId, {
        status,
        lastSeenAt,
      });

      const payload: RealtimePresenceUpdateEvent = {
        userId,
        status: filtered.status,
        lastSeenAt: filtered.lastSeenAt || '',
      };

      this.emitToUser(observerId, 'presence:update', payload);
    }

    for (const client of this.clients.values()) {
      if (!client.presenceSubscriptions.has(userId)) continue;
      if (!this.store.canViewPresence(userId, client.userId)) continue;
      const filtered = this.store.getUserPresenceFiltered(userId, client.userId, { status, lastSeenAt });
      this.emitToSocket(client.socketId, 'presence:update', { userId, ...filtered });
    }

    this.emit('presence:change', { userId, status, lastSeenAt });
  }

  /**
   * Retrieves privacy-filtered presence for a target user relative to caller
   */
  public getUserPresence(
    targetUserId: string,
    observerUserId: string = targetUserId
  ): PresenceState {
    const raw = this.presenceState.get(targetUserId) || {
      userId: targetUserId,
      status: PresenceStatus.OFFLINE,
      lastSeenAt: new Date(0).toISOString(),
      authoritativeAt: new Date(0).toISOString(),
    };
    const filtered = this.store.getUserPresenceFiltered(targetUserId, observerUserId, raw);
    return {
      userId: targetUserId,
      status: filtered.status,
      lastSeenAt: filtered.lastSeenAt ?? null,
      authoritativeAt: raw.authoritativeAt,
    };
  }

  // ============================================================================
  // CONVERSATION ROOM MANAGEMENT (ANTI-IDOR)
  // ============================================================================

  /**
   * Subscribes socket to conversation room with strict membership verification
   */
  public subscribeToConversationRoom(
    socketId: string,
    conversationId: string
  ): { success: boolean; error?: string; statusCode?: number } {
    const client = this.clients.get(socketId);
    if (!client) {
      return { success: false, error: 'Socket not authenticated', statusCode: 401 };
    }

    const isMember = this.store.isConversationMember(conversationId, client.userId);
    if (!isMember) {
      return {
        success: false,
        error: 'Forbidden: You are not an authorized participant in this conversation',
        statusCode: 403,
      };
    }

    const roomId = `conversation:${conversationId}`;
    client.subscribedRooms.add(roomId);
    this.joinRoomInternal(roomId, socketId);

    return { success: true, statusCode: 200 };
  }

  /**
   * Unsubscribes socket from conversation room
   */
  public unsubscribeFromConversationRoom(socketId: string, conversationId: string): { success: boolean } {
    const client = this.clients.get(socketId);
    if (client) {
      const roomId = `conversation:${conversationId}`;
      client.subscribedRooms.delete(roomId);
      this.leaveRoomInternal(roomId, socketId);
    }
    return { success: true };
  }

  public async subscribeToVoiceRoom(socketId: string, roomId: string): Promise<{ success: boolean; error?: string; statusCode?: number }> {
    const client = this.clients.get(socketId);
    if (!client) return { success: false, error: 'Socket not authenticated', statusCode: 401 };
    const room = await this.getVoiceRoomRepository().get(roomId, client.userId);
    if (!room) return { success: false, error: 'Voice room unavailable', statusCode: 403 };
    const roomKey = `voice-room:${roomId}`;
    client.subscribedRooms.add(roomKey);
    this.joinRoomInternal(roomKey, socketId);
    this.emitToSocket(socketId, 'voice-room:state', { room, roomId });
    return { success: true, statusCode: 200 };
  }

  public async canReplayVoiceRoom(userId: string, roomId: string): Promise<boolean> {
    return this.getVoiceRoomRepository().canReplay(roomId, userId);
  }

  public unsubscribeFromVoiceRoom(socketId: string, roomId: string): { success: boolean } {
    const client = this.clients.get(socketId);
    if (client) {
      const roomKey = `voice-room:${roomId}`;
      client.subscribedRooms.delete(roomKey);
      this.leaveRoomInternal(roomKey, socketId);
    }
    return { success: true };
  }

  public emitToAuthorizedRoom(roomId: string, event: string, payload: any): void {
    const ownsReplayMetadata = this.prepareReplayMetadata(event, payload);
    const sockets = this.roomSubscriptions.get(roomId);
    if (sockets) for (const socketId of sockets) this.emitToSocket(socketId, event, payload);
    if (ownsReplayMetadata) this.replayMetadata.delete(payload);
  }

  public getReplayMetadata(payload: unknown): CanonicalRealtimeEvent | undefined {
    return payload !== null && typeof payload === 'object' ? this.replayMetadata.get(payload) : undefined;
  }

  public getEventHistory(): RealtimeEventHistory {
    return this.eventHistory;
  }

  private prepareReplayMetadata(event: string, payload: unknown): boolean {
    if (payload === null || typeof payload !== 'object' || this.replayMetadata.has(payload)) return false;
    const canonical = this.eventHistory.record(event, payload as Record<string, unknown>);
    if (!canonical) return false;
    this.replayMetadata.set(payload, canonical);
    return true;
  }

  public emitToAuthorizedLiveLocation(sessionId: string, event: string, payload: any, allowTerminal = false): void {
    const session = this.store.getLiveLocationSessionForEvent(sessionId);
    if (!session) return;
    for (const client of this.clients.values()) {
      if (!client.liveLocationSubscriptions.has(sessionId)) continue;
      const liveSession = this.store.findSessionById(client.sessionId);
      const sessionValid = !!liveSession && !liveSession.isRevoked && new Date(liveSession.expiresAt).getTime() > Date.now() && liveSession.userId === client.userId && liveSession.deviceId === client.deviceId;
      const authorized = sessionValid && (allowTerminal
        ? this.store.isConversationMember(session.conversationId, client.userId) && !this.store.isBlockedBidirectional(session.ownerId, client.userId)
        : this.store.getLiveLocation(sessionId, client.userId).success);
      if (!authorized) {
        client.liveLocationSubscriptions.delete(sessionId);
        continue;
      }
      this.emitToSocket(client.socketId, event, payload);
    }
  }

  public subscribeToLiveLocation(socketId: string, sessionId: string): { success: boolean; error?: string; statusCode?: number } {
    const client = this.clients.get(socketId);
    if (!client) return { success: false, error: 'Socket not authenticated', statusCode: 401 };
    const access = this.store.getLiveLocation(sessionId, client.userId);
    if (!access.success || !access.session) return { success: false, error: access.error || 'Live location unavailable', statusCode: access.statusCode || 403 };
    const roomId = `conversation:${access.session.conversationId}`;
    client.subscribedRooms.add(roomId);
    client.liveLocationSubscriptions.add(sessionId);
    this.joinRoomInternal(roomId, socketId);
    this.emitToSocket(socketId, 'location:state', { session: access.session });
    return { success: true, statusCode: 200 };
  }

  // ============================================================================
  // REALTIME MESSAGING & AUTO-DELIVERY LIFECYCLE
  // ============================================================================

  /**
   * Dispatches new message to conversation room and direct notification to participants.
   * Auto-delivers message if recipients have active socket connections.
   */
  public broadcastMessage(conversationId: string, message: Message): void {
    const roomId = `conversation:${conversationId}`;
    const event: RealtimeMessageReceivedEvent = {
      message,
      conversationId,
    };

    // 1. Broadcast to conversation room subscribers and member user rooms
    this.emitToRoom(roomId, 'message:received', event);

    const members = this.store.getConversationMembers(conversationId);
    let autoDelivered = false;

    for (const m of members) {
      if (m.userId !== message.senderId) {
        // Emit to user personal notification room
        this.emitToUser(m.userId, 'message:received', event);

        // If recipient has active connected devices, auto-transition to DELIVERED
        const recipientSockets = this.userToSockets.get(m.userId);
        if (recipientSockets && recipientSockets.size > 0) {
          const ackResult = this.store.acknowledgeDelivery(conversationId, m.userId, [message.id]);
          if (ackResult.success && ackResult.updatedMessageIds.includes(message.id)) {
            autoDelivered = true;
          }
        }
      }
    }

    // 2. If auto-delivered to active recipient, notify sender and conversation room
    if (autoDelivered) {
      const updatedMsg = this.store.getConversationMessages(conversationId, message.senderId, undefined, 1);
      const deliveryEvent: RealtimeMessageStatusUpdateEvent = {
        messageId: message.id,
        conversationId,
        status: 'delivered',
        userId: members.find((m) => m.userId !== message.senderId)?.userId || 'system',
        updatedAt: new Date().toISOString(),
      };

      this.emitToRoom(roomId, 'message:status_update', deliveryEvent);
      this.emitToUser(message.senderId, 'message:status_update', deliveryEvent);
    }
  }

  /**
   * Broadcasts message edit to all participants in conversation room and personal rooms
   */
  public broadcastMessageUpdated(conversationId: string, message: Message): void {
    const roomId = `conversation:${conversationId}`;
    const event: RealtimeMessageUpdatedEvent = {
      messageId: message.id,
      conversationId,
      content: message.content,
      isEdited: message.isEdited,
      editedAt: message.editedAt || message.updatedAt,
      linkPreview: message.linkPreview,
    };

    this.emitToRoom(roomId, 'message:updated', event);

    const members = this.store.getConversationMembers(conversationId);
    for (const m of members) {
      this.emitToUser(m.userId, 'message:updated', event);
    }
  }

  /**
   * Broadcasts message deletion event to participants
   */
  public broadcastMessageDeleted(
    conversationId: string,
    messageId: string,
    isDeletedForEveryone: boolean,
    deletedBy: string,
    deletedAt: string,
    deletedFor?: string[]
  ): void {
    const roomId = `conversation:${conversationId}`;
    const event: RealtimeMessageDeletedEvent = {
      messageId,
      conversationId,
      isDeletedForEveryone,
      deletedBy,
      deletedAt,
      deletedFor,
    };

    if (isDeletedForEveryone) {
      this.emitToRoom(roomId, 'message:deleted', event);
      const members = this.store.getConversationMembers(conversationId);
      for (const m of members) {
        this.emitToUser(m.userId, 'message:deleted', event);
      }
    } else {
      // Delete for self: notify user's devices
      this.emitToUser(deletedBy, 'message:deleted', event);
    }
  }

  public broadcastMessagePin(conversationId: string, messageId: string, pinned: boolean, pinnedBy: string, pinnedAt?: string): void {
    const event: RealtimeMessagePinEvent = { messageId, conversationId, pinned, pinnedBy, pinnedAt };
    this.emitToRoom(`conversation:${conversationId}`, pinned ? 'message:pinned' : 'message:unpinned', event);
    for (const member of this.store.getConversationMembers(conversationId)) {
      this.emitToUser(member.userId, pinned ? 'message:pinned' : 'message:unpinned', event);
    }
  }

  public broadcastMessageExpired(conversationId: string, messageId: string, expiredAt: string): void {
    const event: RealtimeMessageExpiredEvent = { messageId, conversationId, expiredAt };
    this.emitToRoom(`conversation:${conversationId}`, 'message:expired', event);
    for (const member of this.store.getConversationMembers(conversationId)) {
      this.emitToUser(member.userId, 'message:expired', event);
    }
  }

  /**
   * Broadcasts reaction add/remove/update event
   */
  public broadcastMessageReaction(
    conversationId: string,
    messageId: string,
    userId: string,
    emoji: string,
    action: 'added' | 'removed' | 'updated',
    reactions: MessageReaction[]
  ): void {
    const roomId = `conversation:${conversationId}`;
    const event: RealtimeMessageReactionEvent = {
      messageId,
      conversationId,
      userId,
      emoji,
      action,
      reactions,
    };

    this.emitToRoom(roomId, 'message:reaction_updated', event);

    const members = this.store.getConversationMembers(conversationId);
    for (const m of members) {
      this.emitToUser(m.userId, 'message:reaction_updated', event);
    }
  }

  public broadcastPollVote(conversationId: string, poll: import('../../../../../packages/shared-types/src/index.ts').Poll): void {
    this.emitToRoom(`conversation:${conversationId}`, 'poll:vote', { poll });
  }

  /**
   * Broadcasts message forwarding event across source and destination channels
   */
  public broadcastMessageForwarded(
    sourceConversationId: string,
    targetConversationIds: string[],
    messageIds: string[],
    forwardedBy: string
  ): void {
    const event: RealtimeMessageForwardedEvent = {
      messageIds,
      sourceConversationId,
      targetConversationIds,
      forwardedBy,
    };

    this.emitToRoom(`conversation:${sourceConversationId}`, 'message:forwarded', event);
    for (const targetId of targetConversationIds) {
      this.emitToRoom(`conversation:${targetId}`, 'message:forwarded', event);
    }
  }

  /**
   * Handles delivery acknowledgment from a recipient device
   */
  public acknowledgeDelivery(
    socketId: string,
    conversationId: string,
    messageIds: string[]
  ): { success: boolean; updatedMessageIds: string[]; error?: string; statusCode?: number } {
    const client = this.clients.get(socketId);
    if (!client) {
      return { success: false, error: 'Socket not authenticated', statusCode: 401, updatedMessageIds: [] };
    }

    const result = this.store.acknowledgeDelivery(conversationId, client.userId, messageIds);
    if (result.success && result.updatedMessageIds.length > 0) {
      const now = new Date().toISOString();
      const roomId = `conversation:${conversationId}`;

      for (const msgId of result.updatedMessageIds) {
        const event: RealtimeMessageStatusUpdateEvent = {
          messageId: msgId,
          conversationId,
          status: 'delivered',
          userId: client.userId,
          updatedAt: now,
        };
        this.emitToRoom(roomId, 'message:status_update', event);
      }

      const batchEvent: RealtimeMessageBatchStatusUpdateEvent = {
        messageIds: result.updatedMessageIds,
        conversationId,
        status: 'delivered',
        userId: client.userId,
        updatedAt: now,
      };
      this.emitToRoom(roomId, 'message:batch_status_update', batchEvent);
    }

    return result;
  }

  /**
   * Handles read receipt update from a participant viewing conversation
   */
  public markConversationAsRead(
    socketId: string,
    conversationId: string,
    upToMessageId?: string
  ): {
    success: boolean;
    readMessageIds: string[];
    unreadCount: number;
    lastReadMessageId?: string;
    error?: string;
    statusCode?: number;
  } {
    const client = this.clients.get(socketId);
    if (!client) {
      return {
        success: false,
        error: 'Socket not authenticated',
        statusCode: 401,
        readMessageIds: [],
        unreadCount: 0,
      };
    }

    const result = this.store.markConversationAsRead(conversationId, client.userId, upToMessageId);
    if (result.success && result.readMessageIds.length > 0) {
      const now = new Date().toISOString();
      const roomId = `conversation:${conversationId}`;

      for (const msgId of result.readMessageIds) {
        const event: RealtimeMessageStatusUpdateEvent = {
          messageId: msgId,
          conversationId,
          status: 'read',
          userId: client.userId,
          updatedAt: now,
        };
        this.emitToRoom(roomId, 'message:status_update', event);
      }

      const batchEvent: RealtimeMessageBatchStatusUpdateEvent = {
        messageIds: result.readMessageIds,
        conversationId,
        status: 'read',
        userId: client.userId,
        updatedAt: now,
      };
      this.emitToRoom(roomId, 'message:batch_status_update', batchEvent);

      // Emit read position sync event to members
      this.emitToRoom(roomId, 'conversation:read', {
        conversationId,
        userId: client.userId,
        lastReadMessageId: result.lastReadMessageId,
        unreadCount: result.unreadCount,
      });
    }

    return result;
  }

  // ============================================================================
  // TYPING INDICATORS (EPHEMERAL WITH AUTO-EXPIRY)
  // ============================================================================

  /**
   * Handles debounced typing indicator events with automatic 4-second expiration
   */
  public sendTypingIndicator(
    socketId: string,
    conversationId: string,
    isTyping: boolean
  ): { success: boolean; error?: string; statusCode?: number } {
    const client = this.clients.get(socketId);
    if (!client) {
      return { success: false, error: 'Unauthenticated socket', statusCode: 401 };
    }

    const isMember = this.store.isConversationMember(conversationId, client.userId);
    if (!isMember) {
      return { success: false, error: 'Forbidden: Unauthorized conversation', statusCode: 403 };
    }

    const key = `${conversationId}:${client.userId}`;
    const roomId = `conversation:${conversationId}`;

    if (isTyping) {
      // Clear existing expiration timer if user was already typing
      const existing = this.typingIndicators.get(key);
      if (existing?.timer) {
        clearTimeout(existing.timer);
      }

      // 4-second TTL for automatic expiration
      const timer = setTimeout(() => {
        const current = this.typingIndicators.get(key);
        if (current && Date.now() >= current.expiresAt) {
          this.typingIndicators.delete(key);
          this.emitToRoom(roomId, 'typing:indicator', {
            conversationId,
            userId: client.userId,
            isTyping: false,
          } as RealtimeTypingIndicatorEvent);
        }
      }, 4000);

      this.typingIndicators.set(key, {
        conversationId,
        userId: client.userId,
        socketId,
        expiresAt: Date.now() + 4000,
        timer,
      });

      // Broadcast to room excluding the sender socket
      this.emitToRoom(
        roomId,
        'typing:indicator',
        {
          conversationId,
          userId: client.userId,
          isTyping: true,
        } as RealtimeTypingIndicatorEvent,
        socketId
      );
    } else {
      const existing = this.typingIndicators.get(key);
      if (existing?.timer) {
        clearTimeout(existing.timer);
      }
      this.typingIndicators.delete(key);

      this.emitToRoom(
        roomId,
        'typing:indicator',
        {
          conversationId,
          userId: client.userId,
          isTyping: false,
        } as RealtimeTypingIndicatorEvent,
        socketId
      );
    }

    return { success: true };
  }

  /**
   * Returns active non-expired typing users for a conversation
   */
  public getActiveTypingUsers(conversationId: string): string[] {
    const now = Date.now();
    const active: string[] = [];

    for (const [key, state] of this.typingIndicators.entries()) {
      if (state.conversationId === conversationId) {
        if (state.expiresAt > now) {
          active.push(state.userId);
        } else {
          if (state.timer) clearTimeout(state.timer);
          this.typingIndicators.delete(key);
        }
      }
    }

    return active;
  }

  // ============================================================================
  // RECONNECTION & STATE SYNCHRONIZATION
  // ============================================================================

  /**
   * Synchronizes conversation messages and status updates after reconnection
   */
  public syncConversation(
    socketId: string,
    conversationId: string,
    since?: string
  ): { success: boolean; data?: RealtimeSyncResponsePayload; error?: string; statusCode?: number } {
    const client = this.clients.get(socketId);
    if (!client) {
      return { success: false, error: 'Socket not authenticated', statusCode: 401 };
    }

    const result = this.store.syncConversation(conversationId, client.userId, since);
    if (!result.success || !result.messages) {
      return {
        success: false,
        error: result.error || 'Failed to synchronize conversation',
        statusCode: result.statusCode || 400,
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        conversationId,
        messages: result.messages,
        statusUpdates: result.statusUpdates || [],
        unreadCount: result.unreadCount || 0,
        lastReadMessageId: result.lastReadMessageId,
      },
    };
  }

  // ============================================================================
  // ROOM SUBSCRIBER MANAGEMENT INTERNALS
  // ============================================================================

  public getConnectedClientCount(): number {
    return this.clients.size;
  }

  public isSocketSubscribed(socketId: string, roomId: string): boolean {
    const client = this.clients.get(socketId);
    return !!client && client.subscribedRooms.has(roomId);
  }

  public getRoomSubscriberCount(roomId: string): number {
    return this.roomSubscriptions.get(roomId)?.size || 0;
  }

  public getUserSocketCount(userId: string): number {
    return this.userToSockets.get(userId)?.size || 0;
  }

  public getSubscribedRooms(socketId: string): string[] {
    return [...(this.clients.get(socketId)?.subscribedRooms || [])].sort();
  }

  private joinRoomInternal(roomId: string, socketId: string) {
    if (!this.roomSubscriptions.has(roomId)) {
      this.roomSubscriptions.set(roomId, new Set());
    }
    this.roomSubscriptions.get(roomId)!.add(socketId);
  }

  private leaveRoomInternal(roomId: string, socketId: string) {
    const subs = this.roomSubscriptions.get(roomId);
    if (subs) {
      subs.delete(socketId);
      if (subs.size === 0) {
        this.roomSubscriptions.delete(roomId);
      }
    }
  }

  /**
   * Reset for testing
   */
  public resetForTesting(): void {
    for (const state of this.typingIndicators.values()) {
      if (state.timer) clearTimeout(state.timer);
    }
    this.clients.clear();
    this.userToSockets.clear();
    this.roomSubscriptions.clear();
    this.eventListeners.clear();
    this.presenceState.clear();
    this.typingIndicators.clear();
  }

  private getVoiceRoomRepository(): PostgresVoiceRoomRepository {
    this.voiceRoomRepository ||= new PostgresVoiceRoomRepository();
    return this.voiceRoomRepository;
  }
}
