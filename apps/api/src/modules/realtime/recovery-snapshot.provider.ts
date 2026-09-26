import type { AuthenticatedUserContext } from '../auth/auth.guard.ts';
import { CallsService } from '../calls/calls.service.ts';
import type { RecoveryResult, RealtimeRecoverySnapshot } from '../../../../../packages/shared-types/src/realtime-transport.ts';
import { RealtimeService } from './realtime.service.ts';

export type RecoverySnapshot = Omit<RealtimeRecoverySnapshot, 'transientEventsRestored'> & {
  transientEventsRestored: boolean;
  recoveryResults?: RecoveryResult[];
  rooms: RealtimeRecoverySnapshot['rooms'] & {
    roomStates?: Array<Record<string, unknown>>;
  };
  presence: RealtimeRecoverySnapshot['presence'] & {
    state?: Record<string, unknown>;
  };
  callState: RealtimeRecoverySnapshot['callState'] & {
    activeCall?: Record<string, unknown> | null;
    activeVoiceRooms?: Array<Record<string, unknown>>;
  };
};

export class RecoverySnapshotProvider {
  constructor(
    private readonly realtime = RealtimeService.getInstance(),
    private readonly calls = CallsService.getInstance(),
  ) {}

  public async getSnapshot(user: AuthenticatedUserContext, connectionId: string, clientGeneration: number, correlationId: string): Promise<RecoverySnapshot> {
    const roomIds = this.realtime.getSubscribedRooms(connectionId);
    const roomStates: Array<Record<string, unknown>> = [];
    const activeVoiceRooms: Array<Record<string, unknown>> = [];

    for (const roomId of roomIds) {
      if (!roomId.startsWith('voice-room:')) {
        roomStates.push({ roomId, roomType: roomId.startsWith('conversation:') ? 'conversation' : 'user' });
        continue;
      }

      const voiceRoomId = roomId.slice('voice-room:'.length);
      const result = await this.calls.getVoiceRoom(voiceRoomId, user.userId);
      if (!result.success) {
        if ((result.statusCode ?? 500) >= 500) {
          throw new Error(result.error || 'Voice room recovery failed');
        }
        continue;
      }
      if (!result.room) continue;
      roomStates.push({ roomId, roomType: 'voice-room', room: result.room });
      if (result.room.participants.some((participant) => participant.userId === user.userId && participant.state === 'active')) {
        activeVoiceRooms.push(result.room as unknown as Record<string, unknown>);
      }
    }

    const activeCall = await this.calls.getActiveCallForUser(user.userId);
    const presence = this.realtime.getUserPresence(user.userId, user.userId);

    return {
      snapshotVersion: Date.now(),
      correlationId,
      clientGeneration,
      serverConnectionId: connectionId,
      sessionId: user.sessionId,
      deviceId: user.deviceId,
      connectionState: 'connected',
      rooms: { availability: 'available', roomIds, roomStates },
      presence: { availability: 'available', state: presence as unknown as Record<string, unknown> },
      callState: {
        availability: 'available',
        activeCall: activeCall ? activeCall as unknown as Record<string, unknown> : null,
        activeVoiceRooms,
      },
      transientEventsRestored: false,
    };
  }
}