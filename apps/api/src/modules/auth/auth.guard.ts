import { UserRole, ApiErrorEnvelope } from '../../../../../packages/shared-types/src/index.ts';
import { CryptoService } from './crypto.service.ts';
import { AuthStore } from './auth.store.ts';
import { TokenPayload } from './auth.service.ts';
import { SecurityService } from '../security/security.service.ts';

export interface AuthenticatedUserContext {
  userId: string;
  role: UserRole;
  sessionId: string;
  deviceId: string;
}

export interface AuthGuardResult {
  authenticated: boolean;
  user?: AuthenticatedUserContext;
  error?: ApiErrorEnvelope;
}

export class AuthGuard {
  private static store = AuthStore.getInstance();

  /**
   * Validates Authorization: Bearer <token> header
   */
  public static authenticate(authHeader?: string): AuthGuardResult {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return {
        authenticated: false,
        error: {
          success: false,
          statusCode: 401,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication token is required to access this resource.',
          },
          meta: {
            timestamp: new Date().toISOString(),
            requestId: 'auth_guard',
          },
        },
      };
    }

    const token = authHeader.substring(7).trim();
    const verification = CryptoService.verifyToken<TokenPayload>(token);

    if (!verification.valid || !verification.payload) {
      return {
        authenticated: false,
        error: {
          success: false,
          statusCode: 401,
          error: {
            code: verification.expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
            message: verification.expired
              ? 'Your access token has expired. Please refresh your session.'
              : 'The provided authentication token is invalid or has been tampered with.',
          },
          meta: {
            timestamp: new Date().toISOString(),
            requestId: 'auth_guard',
          },
        },
      };
    }

    const payload = verification.payload;

    // Verify session in active registry
    const session = this.store.findSessionById(payload.sessionId);
    if (!session || session.isRevoked || new Date(session.expiresAt) <= new Date()) {
      return {
        authenticated: false,
        error: {
          success: false,
          statusCode: 401,
          error: {
            code: 'SESSION_REVOKED',
            message: 'This session has been revoked or expired. Please sign in again.',
          },
          meta: {
            timestamp: new Date().toISOString(),
            requestId: 'auth_guard',
          },
        },
      };
    }

    if (session.userId !== payload.sub || session.deviceId !== payload.deviceId || this.store.isDeviceRevoked(payload.sub, payload.deviceId)) {
      return {
        authenticated: false,
        error: {
          success: false,
          statusCode: 401,
          error: { code: 'DEVICE_REVOKED', message: 'This device is revoked or no longer authorized.' },
          meta: { timestamp: new Date().toISOString(), requestId: 'auth_guard' },
        },
      };
    }

    // Refresh last active timestamp
    this.store.updateSessionActivity(session.id);

    return {
      authenticated: true,
      user: {
        userId: payload.sub,
        role: payload.role,
        sessionId: payload.sessionId,
        deviceId: payload.deviceId,
      },
    };
  }

  /**
   * Role-Based Access Control (RBAC) Guard
   */
  public static authorizeRoles(userRole: UserRole, allowedRoles: UserRole[]): boolean {
    return allowedRoles.includes(userRole);
  }

  /**
   * Helper to return 403 Forbidden error response
   */
  public static forbiddenError(message: string = 'Access denied. You do not have permission to access this resource.'): ApiErrorEnvelope {
    return {
      success: false,
      statusCode: 403,
      error: {
        code: 'FORBIDDEN',
        message,
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: 'auth_guard',
      },
    };
  }
}
