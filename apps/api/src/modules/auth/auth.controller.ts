import {
  RegisterDto,
  LoginDto,
  RefreshTokenDto,
  LogoutDto,
  ApiResponseEnvelope,
  ApiErrorEnvelope,
  AuthResponse,
  DeviceSession,
} from '../../../../../packages/shared-types/src/index.ts';
import { AuthService } from './auth.service.ts';
import { AuthGuard } from './auth.guard.ts';

export class AuthController {
  private authService: AuthService;

  constructor(authService?: AuthService) {
    this.authService = authService || new AuthService();
  }

  async register(
    dto: RegisterDto,
    ip: string = '127.0.0.1',
    userAgent?: string
  ): Promise<ApiResponseEnvelope<AuthResponse> | ApiErrorEnvelope> {
    return this.authService.register(dto, ip, userAgent);
  }

  async login(
    dto: LoginDto,
    ip: string = '127.0.0.1',
    userAgent?: string
  ): Promise<ApiResponseEnvelope<AuthResponse> | ApiErrorEnvelope> {
    return this.authService.login(dto, ip, userAgent);
  }

  async refresh(
    dto: RefreshTokenDto,
    ip: string = '127.0.0.1'
  ): Promise<ApiResponseEnvelope<{ tokens: any; session: DeviceSession }> | ApiErrorEnvelope> {
    return this.authService.refreshToken(dto, ip);
  }

  async logout(
    authHeader: string | undefined,
    dto?: LogoutDto
  ): Promise<ApiResponseEnvelope<{ message: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.authService.logout(auth.user.userId, auth.user.sessionId, dto);
  }

  async getSessions(
    authHeader: string | undefined
  ): Promise<ApiResponseEnvelope<DeviceSession[]> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.authService.getSessions(auth.user.userId);
  }

  async revokeSession(
    authHeader: string | undefined,
    sessionIdToRevoke: string
  ): Promise<ApiResponseEnvelope<{ success: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.authService.revokeSession(auth.user.userId, sessionIdToRevoke);
  }

  async revokeOtherSessions(
    authHeader: string | undefined
  ): Promise<ApiResponseEnvelope<{ revokedCount: number }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.authService.revokeOtherSessions(auth.user.userId, auth.user.sessionId);
  }
}

