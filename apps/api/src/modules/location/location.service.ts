import { AuthStore } from '../auth/auth.store.ts';
import { RealtimeService } from '../realtime/realtime.service.ts';
import { LiveLocationSession, StartLiveLocationDTO, UpdateLiveLocationDTO } from '../../../../../packages/shared-types/src/index.ts';

export class LocationService {
  private static instance: LocationService;
  constructor(private store = AuthStore.getInstance(), private realtime = RealtimeService.getInstance()) {}

  static getInstance(): LocationService {
    if (!this.instance) this.instance = new LocationService();
    return this.instance;
  }

  start(ownerId: string, dto: StartLiveLocationDTO) {
    const result = this.store.startLiveLocation(ownerId, dto);
    if (result.success && result.session) this.emit(result.session, 'location:started', { session: this.publicSession(result.session) });
    return result;
  }

  get(sessionId: string, viewerId: string) { return this.store.getLiveLocation(sessionId, viewerId); }

  update(ownerId: string, dto: UpdateLiveLocationDTO) {
    const result = this.store.updateLiveLocation(ownerId, dto);
    if (result.success && result.session) this.emit(result.session, 'location:updated', { session: this.publicSession(result.session) });
    return result;
  }

  end(ownerId: string, sessionId: string) {
    const result = this.store.endLiveLocation(ownerId, sessionId);
    if (result.success && result.session) this.emit(result.session, 'location:ended', { sessionId, conversationId: result.session.conversationId, ownerId }, true);
    return result;
  }

  expire() {
    const expiredIds = this.store.expireLiveLocations();
    for (const sessionId of expiredIds) {
      const session = this.store.getLiveLocationSessionForEvent(sessionId);
      if (session) this.realtime.emitToAuthorizedLiveLocation(sessionId, 'location:expired', { sessionId, conversationId: session.conversationId }, true);
    }
    return { expiredIds, expiredCount: expiredIds.length };
  }

  private emit(session: LiveLocationSession, event: string, payload: Record<string, unknown>, allowTerminal = false) {
    this.realtime.emitToAuthorizedLiveLocation(session.id, event, payload, allowTerminal);
  }

  private publicSession(session: LiveLocationSession): LiveLocationSession { return { ...session, latestLocation: session.latestLocation ? { ...session.latestLocation } : undefined }; }
}
