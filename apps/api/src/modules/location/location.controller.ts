import { ApiErrorEnvelope, ApiResponseEnvelope, StartLiveLocationDTO, UpdateLiveLocationDTO } from '../../../../../packages/shared-types/src/index.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { LocationService } from './location.service.ts';

export class LocationController {
  constructor(private service = LocationService.getInstance()) {}
  private meta() { return { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` }; }
  private result(result: { success: boolean; session?: unknown; error?: string; statusCode?: number }, successCode = 200): ApiResponseEnvelope<unknown> | ApiErrorEnvelope {
    if (!result.success) return { success: false, statusCode: result.statusCode || 400, error: { code: 'LOCATION_OPERATION_FAILED', message: result.error || 'Live-location operation failed' }, meta: this.meta() };
    return { success: true, statusCode: result.statusCode || successCode, data: result.session || {}, meta: this.meta() };
  }
  start(authHeader: string | undefined, body: StartLiveLocationDTO) {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.result(this.service.start(auth.user.userId, body), 201);
  }
  get(authHeader: string | undefined, sessionId: string) {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.result(this.service.get(sessionId, auth.user.userId));
  }
  update(authHeader: string | undefined, body: UpdateLiveLocationDTO) {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.result(this.service.update(auth.user.userId, body));
  }
  end(authHeader: string | undefined, sessionId: string) {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.result(this.service.end(auth.user.userId, sessionId));
  }
}
