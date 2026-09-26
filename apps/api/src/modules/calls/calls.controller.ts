import {
  ApiResponseEnvelope,
  ApiErrorEnvelope,
  CallSession,
  CallHistoryItem,
  CallRtcConfiguration,
  InitiateCallDTO,
  SignalCallDTO,
  UpdateCallMediaDTO,
  CallType,
  CallStatus,
  CallEndReason,
  CallHistoryQueryDTO,
  CreateVoiceRoomDTO,
  JoinVoiceRoomDTO,
} from '../../../../../packages/shared-types/src/index.ts';
import { CallsService } from './calls.service.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { CryptoService } from '../auth/crypto.service.ts';

export class CallsController {
  private callsService: CallsService;

  constructor(callsService?: CallsService) {
    this.callsService = callsService || CallsService.getInstance();
  }

  private createMeta() {
    return {
      timestamp: new Date().toISOString(),
      requestId: `req_${CryptoService.randomBytesHex(6)}`,
    };
  }

  /**
   * POST /api/v1/calls/initiate
   * Initiates a new call session
   */
  async initiateCall(
    authHeader: string | undefined,
    body: InitiateCallDTO
  ): Promise<ApiResponseEnvelope<CallSession> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.recipientId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'recipientId is required to initiate a call',
        },
        meta: this.createMeta(),
      };
    }

    const type = body.type || CallType.AUDIO;
    const result = await this.callsService.initiateCall(auth.user.userId, {
      ...body,
      type,
    });

    if (!result.success || !result.call) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: 'CALL_INITIATION_FAILED',
          message: result.error || 'Failed to initiate call',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 201,
      data: result.call,
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/calls/:id/respond
   * Responds to an incoming call: ringing, accept, decline, busy
   */
  async respondToCall(
    authHeader: string | undefined,
    callId: string,
    body: { action: 'ringing' | 'accept' | 'decline' | 'busy'; deviceId?: string }
  ): Promise<ApiResponseEnvelope<CallSession> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!callId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'callId is required',
        },
        meta: this.createMeta(),
      };
    }

    if (!body || !body.action) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'action is required (ringing, accept, decline, or busy)',
        },
        meta: this.createMeta(),
      };
    }

    const result = await this.callsService.respondToCall(
      auth.user.userId,
      callId,
      body.action,
      body.deviceId
    );

    if (!result.success || !result.call) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: 'CALL_RESPONSE_FAILED',
          message: result.error || 'Failed to respond to call',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.call,
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/calls/:id/connected
   * Marks call as connected once WebRTC media exchange succeeds
   */
  async markConnected(
    authHeader: string | undefined,
    callId: string
  ): Promise<ApiResponseEnvelope<CallSession> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = await this.callsService.markConnected(auth.user.userId, callId);
    if (!result.success || !result.call) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: 'CALL_CONNECTION_FAILED',
          message: result.error || 'Failed to transition call to connected',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.call,
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/calls/:id/end
   * Ends or cancels an active or ringing call
   */
  async endCall(
    authHeader: string | undefined,
    callId: string,
    body?: { reason?: CallEndReason }
  ): Promise<ApiResponseEnvelope<CallSession> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = await this.callsService.endCall(
      auth.user.userId,
      callId,
      body?.reason
    );

    if (!result.success || !result.call) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: 'CALL_END_FAILED',
          message: result.error || 'Failed to end call',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.call,
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/calls/:id/signal
   * Relays WebRTC SDP or ICE candidates securely between call participants
   */
  async relaySignal(
    authHeader: string | undefined,
    callId: string,
    body: { targetUserId: string; signalType: 'offer' | 'answer' | 'ice-candidate'; payload: any }
  ): Promise<ApiResponseEnvelope<{ relayed: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.targetUserId || !body.signalType) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'targetUserId and signalType are required',
        },
        meta: this.createMeta(),
      };
    }

    const result = await this.callsService.relaySignal(auth.user.userId, {
      callId,
      targetUserId: body.targetUserId,
      signalType: body.signalType,
      payload: body.payload,
    });

    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: 'SIGNAL_RELAY_FAILED',
          message: result.error || 'Failed to relay signal',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { relayed: true },
      meta: this.createMeta(),
    };
  }

  /**
   * PATCH /api/v1/calls/:id/media
   * Updates participant audio/video mute states
   */
  async updateMediaState(
    authHeader: string | undefined,
    callId: string,
    body: { isMuted?: boolean; isVideoOff?: boolean }
  ): Promise<ApiResponseEnvelope<{ updated: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = await this.callsService.updateMediaState(auth.user.userId, {
      callId,
      isMuted: body?.isMuted,
      isVideoOff: body?.isVideoOff,
    });

    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: 'MEDIA_UPDATE_FAILED',
          message: result.error || 'Failed to update call media state',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { updated: true },
      meta: this.createMeta(),
    };
  }

  /**
   * GET /api/v1/calls/:id
   * Retrieves single call session details
   */
  async getCallSession(
    authHeader: string | undefined,
    callId: string
  ): Promise<ApiResponseEnvelope<CallSession> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = await this.callsService.getCallSession(auth.user.userId, callId);
    if (!result.success || !result.call) {
      return {
        success: false,
        statusCode: result.statusCode || 404,
        error: {
          code: 'CALL_NOT_FOUND',
          message: result.error || 'Call session not found',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.call,
      meta: this.createMeta(),
    };
  }

  /**
   * GET /api/v1/calls/history
   * Retrieves paginated call history
   */
  async getCallHistory(
    authHeader: string | undefined,
    query?: CallHistoryQueryDTO
  ): Promise<ApiResponseEnvelope<CallHistoryItem[]> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = await this.callsService.getCallHistory(auth.user.userId, query);
    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 500,
        error: {
          code: 'CALL_HISTORY_FAILED',
          message: 'Failed to retrieve call history',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.calls,
      meta: {
        ...this.createMeta(),
        pagination: {
          page: Math.floor((query?.offset || 0) / (query?.limit || 50)) + 1,
          limit: query?.limit || 50,
          total: result.total,
          totalPages: Math.ceil(result.total / (query?.limit || 50)) || 1,
        },
      },
    };
  }

  /**
   * GET /api/v1/calls/config
   * Returns WebRTC ICE/STUN/TURN configuration
   */
  async getRtcConfig(
    authHeader: string | undefined
  ): Promise<ApiResponseEnvelope<CallRtcConfiguration> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = await this.callsService.getRtcConfig(auth.user.userId);
    return {
      success: true,
      statusCode: 200,
      data: result.config,
      meta: this.createMeta(),
    };
  }

  async createVoiceRoom(authHeader: string | undefined, body: CreateVoiceRoomDTO): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.roomResponse(await this.callsService.createVoiceRoom(auth.user.userId, body), 201);
  }

  async getVoiceRoom(authHeader: string | undefined, roomId: string): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.roomResponse(await this.callsService.getVoiceRoom(roomId, auth.user.userId), 200);
  }

  async joinVoiceRoom(authHeader: string | undefined, roomId: string, body: JoinVoiceRoomDTO): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.roomResponse(await this.callsService.joinVoiceRoom(auth.user.userId, roomId, body), 200);
  }

  async leaveVoiceRoom(authHeader: string | undefined, roomId: string, deviceId: string): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.roomResponse(await this.callsService.leaveVoiceRoom(auth.user.userId, roomId, deviceId), 200);
  }

  async updateVoiceRoomMedia(authHeader: string | undefined, body: { roomId: string; isMuted?: boolean; isVideoOff?: boolean }): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.roomResponse(this.callsService.updateVoiceRoomMedia(auth.user.userId, body), 200);
  }

  async muteVoiceRoomParticipant(authHeader: string | undefined, roomId: string, targetUserId: string, isMuted: boolean): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.roomResponse(this.callsService.muteVoiceRoomParticipant(auth.user.userId, roomId, targetUserId, isMuted), 200);
  }

  async removeVoiceRoomParticipant(authHeader: string | undefined, roomId: string, targetUserId: string): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.roomResponse(this.callsService.removeVoiceRoomParticipant(auth.user.userId, roomId, targetUserId), 200);
  }

  async assignVoiceRoomModerator(authHeader: string | undefined, roomId: string, targetUserId: string): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.roomResponse(this.callsService.assignVoiceRoomModerator(auth.user.userId, roomId, targetUserId), 200);
  }

  async endVoiceRoom(authHeader: string | undefined, roomId: string): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.roomResponse(await this.callsService.endVoiceRoom(auth.user.userId, roomId), 200);
  }

  private roomResponse(result: { success: boolean; room?: any; participant?: any; error?: string; statusCode?: number }, successCode: number): ApiResponseEnvelope<any> | ApiErrorEnvelope {
    if (!result.success) return { success: false, statusCode: result.statusCode || 400, error: { code: 'VOICE_ROOM_OPERATION_FAILED', message: result.error || 'Voice room operation failed' }, meta: this.createMeta() };
    return { success: true, statusCode: result.statusCode || successCode, data: result.room || result.participant || { updated: true }, meta: this.createMeta() };
  }
}
