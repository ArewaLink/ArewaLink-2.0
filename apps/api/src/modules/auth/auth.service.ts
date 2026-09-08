import {
  RegisterDto,
  LoginDto,
  RefreshTokenDto,
  LogoutDto,
  ApiResponseEnvelope,
  ApiErrorEnvelope,
  AuthResponse,
  AuthTokens,
  DeviceSession,
  UserRole,
  AccountStatus,
  DevicePlatform,
  PrivacyVisibility,
  UserPrivacySettings,
} from '../../../../../packages/shared-types/src/index.ts';
import { CryptoService } from './crypto.service.ts';
import { AuthValidator } from './auth.validator.ts';
import { AuthStore, StoredSessionRecord } from './auth.store.ts';
import { authEndpointLimiter } from './rate-limiter.ts';
import { SecurityService } from '../security/security.service.ts';
import { AbuseControlService, ABUSE_POLICIES } from '../abuse/abuse.service.ts';

export interface TokenPayload {
  sub: string; // userId
  sessionId: string;
  role: UserRole;
  deviceId: string;
}

export class AuthService {
  private store: AuthStore;
  private abuse = new AbuseControlService();
  private readonly ACCESS_TOKEN_TTL_SEC = 900; // 15 minutes
  private readonly REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

  constructor(store?: AuthStore) {
    this.store = store || AuthStore.getInstance();
  }

  /**
   * Safe Register Handler
   */
  public async register(
    dto: RegisterDto,
    clientIp: string = '127.0.0.1',
    userAgent: string = 'ArewaLink-Client'
  ): Promise<ApiResponseEnvelope<AuthResponse> | ApiErrorEnvelope> {
    const rateCheck = authEndpointLimiter.check(clientIp);
    const abuseCheck = this.abuse.check(ABUSE_POLICIES.auth, { ip: clientIp });
    if (!rateCheck.allowed || !abuseCheck.allowed) {
      return this.createErrorResponse(
        429,
        'RATE_LIMIT_EXCEEDED',
        'Too many registration attempts. Please wait a moment before trying again.'
      );
    }

    // 1. Validate Input
    const validation = AuthValidator.validateRegisterInput(dto);
    if (!validation.valid) {
      return this.createErrorResponse(400, 'VALIDATION_FAILED', 'Invalid registration data', validation.errors);
    }

    const normalizedPhone = CryptoService.normalizeNigerianPhone(dto.phoneNumber);

    // 2. Check Uniqueness
    if (this.store.isPhoneRegistered(normalizedPhone)) {
      return this.createErrorResponse(409, 'PHONE_ALREADY_REGISTERED', 'This phone number is already registered.', [
        { field: 'phoneNumber', message: 'Phone number already in use' },
      ]);
    }

    // Generate handle if not provided
    const handle = dto.handle
      ? dto.handle.toLowerCase().replace(/^@/, '')
      : `user_${normalizedPhone.slice(-6)}_${Math.floor(100 + Math.random() * 900)}`;

    if (this.store.isHandleRegistered(handle)) {
      return this.createErrorResponse(409, 'HANDLE_TAKEN', 'This username is already taken. Please choose another.', [
        { field: 'handle', message: 'Handle is already taken' },
      ]);
    }

    if (dto.email && this.store.isEmailRegistered(dto.email)) {
      return this.createErrorResponse(409, 'EMAIL_TAKEN', 'This email address is already registered.', [
        { field: 'email', message: 'Email is already registered' },
      ]);
    }

    // 3. Hash Password Safely
    const { hash, salt } = CryptoService.hashPassword(dto.password);

    const userId = CryptoService.randomUUID();
    const now = new Date().toISOString();

    const defaultPrivacy: UserPrivacySettings = {
      phoneNumberVisibility: PrivacyVisibility.CONTACTS,
      lastSeenVisibility: PrivacyVisibility.EVERYONE,
      onlineStatusVisibility: PrivacyVisibility.EVERYONE,
      profilePhotoVisibility: PrivacyVisibility.EVERYONE,
      whoCanAddToGroups: PrivacyVisibility.EVERYONE,
      whoCanCallMe: PrivacyVisibility.EVERYONE,
      readReceiptsEnabled: true,
    };

    // 4. Create Account & Profile
    const { profile } = this.store.createAccountWithProfile({
      id: userId,
      phoneNumber: normalizedPhone,
      email: dto.email ? dto.email.toLowerCase() : undefined,
      handle,
      passwordHash: hash,
      passwordSalt: salt,
      status: AccountStatus.ACTIVE,
      role: UserRole.USER,
      isVerified: false,
      createdAt: now,
      updatedAt: now,
      profile: {
        id: CryptoService.randomUUID(),
        userId,
        phoneNumber: normalizedPhone,
        email: dto.email ? dto.email.toLowerCase() : undefined,
        handle,
        fullName: dto.fullName.trim(),
        avatarUrl: '',
        bio: '',
        statusMessage: 'Assalamu alaikum! I am using ArewaLink.',
        role: UserRole.USER,
        isVerified: false,
        privacy: defaultPrivacy,
        createdAt: now,
        updatedAt: now,
      },
    });

    // 5. Create Initial Device Session & Tokens
    const deviceId = dto.deviceId || `dev_${CryptoService.randomBytesHex(8)}`;
    const deviceName = dto.deviceName || 'Web Browser';
    const platform = dto.platform || DevicePlatform.WEB;

    const { tokens, session } = this.issueSessionTokens(userId, UserRole.USER, deviceId, deviceName, platform, clientIp, userAgent);

    return {
      success: true,
      statusCode: 201,
      data: {
        user: profile,
        tokens,
        session,
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Safe Login Handler
   */
  public async login(
    dto: LoginDto,
    clientIp: string = '127.0.0.1',
    userAgent: string = 'ArewaLink-Client'
  ): Promise<ApiResponseEnvelope<AuthResponse> | ApiErrorEnvelope> {
    const rateCheck = authEndpointLimiter.check(clientIp);
    const abuseCheck = this.abuse.check(ABUSE_POLICIES.auth, { ip: clientIp });
    if (!rateCheck.allowed || !abuseCheck.allowed) {
      return this.createErrorResponse(
        429,
        'RATE_LIMIT_EXCEEDED',
        'Too many login attempts. Please wait a moment before trying again.'
      );
    }

    const validation = AuthValidator.validateLoginInput(dto);
    if (!validation.valid) {
      return this.createErrorResponse(400, 'VALIDATION_FAILED', 'Invalid login credentials', validation.errors);
    }

    // 1. Locate Account by phone, handle or email
    const account = this.store.findAccountByIdentifier(dto.identifier);

    // Timing-safe check: Always perform a hash verify step even if account was not found
    const dummyHash = '00'.repeat(64);
    const dummySalt = '00'.repeat(32);

    const hashToVerify = account ? account.passwordHash : dummyHash;
    const saltToVerify = account ? account.passwordSalt : dummySalt;

    const isPasswordValid = CryptoService.verifyPassword(dto.password, hashToVerify, saltToVerify);

    if (!account || !isPasswordValid) {
      return this.createErrorResponse(
        401,
        'INVALID_CREDENTIALS',
        'Invalid credentials provided. Please check your details and try again.'
      );
    }

    // 2. Check Account Status
    if (account.status === AccountStatus.SUSPENDED) {
      return this.createErrorResponse(
        403,
        'ACCOUNT_SUSPENDED',
        'This account has been suspended by administration.'
      );
    }

    if (account.status === AccountStatus.DEACTIVATED) {
      return this.createErrorResponse(
        403,
        'ACCOUNT_DEACTIVATED',
        'This account is deactivated.'
      );
    }

    // 3. Update Last Login Timestamp
    this.store.updateAccount(account.id, {
      lastLoginAt: new Date().toISOString(),
    });

    // 4. Retrieve Profile
    const profile = this.store.findProfileByUserId(account.id);
    if (!profile) {
      return this.createErrorResponse(500, 'PROFILE_NOT_FOUND', 'Unable to retrieve user profile.');
    }

    // 5. Establish Device Session & Tokens
    const deviceId = dto.deviceId || `dev_${CryptoService.randomBytesHex(8)}`;
    if (this.store.isDeviceRevoked(account.id, deviceId)) {
      return this.createErrorResponse(401, 'DEVICE_REVOKED', 'This device has been revoked. Please use an authorized device.');
    }
    const deviceName = dto.deviceName || 'Web Client';
    const platform = dto.platform || DevicePlatform.WEB;

    const { tokens, session } = this.issueSessionTokens(
      account.id,
      account.role,
      deviceId,
      deviceName,
      platform,
      clientIp,
      userAgent
    );

    return {
      success: true,
      statusCode: 200,
      data: {
        user: profile,
        tokens,
        session,
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Token Refresh Handler (with Refresh Token Rotation)
   */
  public async refreshToken(
    dto: RefreshTokenDto,
    clientIp: string = '127.0.0.1'
  ): Promise<ApiResponseEnvelope<{ tokens: AuthTokens; session: DeviceSession }> | ApiErrorEnvelope> {
    if (!dto.refreshToken || !dto.deviceId) {
      return this.createErrorResponse(400, 'INVALID_REFRESH_REQUEST', 'Missing refresh token or deviceId');
    }

    const refreshLimit = this.abuse.check(ABUSE_POLICIES.auth, { deviceId: dto.deviceId });
    if (!refreshLimit.allowed) return this.createErrorResponse(429, 'RATE_LIMIT_EXCEEDED', 'Too many session refresh attempts. Please retry later.');

    const tokenHash = CryptoService.hashToken(dto.refreshToken);

    // Search active session
    let matchedSession: StoredSessionRecord | undefined;
    for (const session of (this.store as any).sessions.values()) {
      if (session.refreshTokenHash === tokenHash) {
        matchedSession = session;
        break;
      }
    }

    if (!matchedSession) {
      return this.createErrorResponse(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired session');
    }

    // Check Revocation or Expiry
    const now = new Date().toISOString();
    if (matchedSession.isRevoked || matchedSession.expiresAt <= now) {
      return this.createErrorResponse(401, 'SESSION_EXPIRED', 'Session has expired or was revoked. Please log in again.');
    }

    if (this.store.isDeviceRevoked(matchedSession.userId, matchedSession.deviceId)) {
      return this.createErrorResponse(401, 'DEVICE_REVOKED', 'This device has been revoked. Please use an authorized device.');
    }

    const account = this.store.findAccountById(matchedSession.userId);
    if (!account || account.status !== AccountStatus.ACTIVE) {
      return this.createErrorResponse(401, 'UNAUTHORIZED', 'Account is no longer active.');
    }

    // Rotate refresh token (Invalidate previous, issue new token)
    const newRawRefreshToken = CryptoService.generateRefreshToken();
    const newRefreshTokenHash = CryptoService.hashToken(newRawRefreshToken);
    const newExpiresAt = new Date(Date.now() + this.REFRESH_TOKEN_TTL_MS).toISOString();

    matchedSession.refreshTokenHash = newRefreshTokenHash;
    matchedSession.expiresAt = newExpiresAt;
    matchedSession.lastActiveAt = now;
    matchedSession.ipAddress = clientIp;

    // Issue fresh access token
    const tokenPayload: TokenPayload = {
      sub: account.id,
      sessionId: matchedSession.id,
      role: account.role,
      deviceId: matchedSession.deviceId,
    };

    const newAccessToken = CryptoService.generateToken(tokenPayload, this.ACCESS_TOKEN_TTL_SEC);

    const tokens: AuthTokens = {
      accessToken: newAccessToken,
      refreshToken: newRawRefreshToken,
      tokenType: 'Bearer',
      expiresIn: this.ACCESS_TOKEN_TTL_SEC,
    };

    const publicSession: DeviceSession = {
      id: matchedSession.id,
      userId: matchedSession.userId,
      deviceId: matchedSession.deviceId,
      deviceName: matchedSession.deviceName,
      platform: matchedSession.platform,
      ipAddress: matchedSession.ipAddress,
      userAgent: matchedSession.userAgent,
      isActive: true,
      lastActiveAt: matchedSession.lastActiveAt,
      createdAt: matchedSession.createdAt,
      expiresAt: matchedSession.expiresAt,
    };

    return {
      success: true,
      statusCode: 200,
      data: {
        tokens,
        session: publicSession,
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Safe Logout & Revocation Handler
   */
  public async logout(
    userId: string,
    sessionId?: string,
    dto?: LogoutDto
  ): Promise<ApiResponseEnvelope<{ message: string }> | ApiErrorEnvelope> {
    if (dto?.allDevices) {
      this.store.revokeAllUserSessions(userId);
      return {
        success: true,
        statusCode: 200,
        data: { message: 'All active sessions successfully revoked' },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    if (sessionId) {
      this.store.revokeSession(sessionId);
    } else if (dto?.refreshToken) {
      const hash = CryptoService.hashToken(dto.refreshToken);
      const session = this.store.findActiveSessionByTokenHash(userId, hash);
      if (session) {
        this.store.revokeSession(session.id);
      }
    }

    return {
      success: true,
      statusCode: 200,
      data: { message: 'Successfully logged out' },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Retrieve Active User Sessions
   */
  public async getSessions(userId: string): Promise<ApiResponseEnvelope<DeviceSession[]>> {
    const sessions = this.store.getUserActiveSessions(userId);
    return {
      success: true,
      statusCode: 200,
      data: sessions,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Revoke Specific Device Session
   */
  public async revokeSession(
    userId: string,
    sessionIdToRevoke: string
  ): Promise<ApiResponseEnvelope<{ success: boolean }> | ApiErrorEnvelope> {
    const session = this.store.findSessionById(sessionIdToRevoke);
    if (!session || session.userId !== userId) {
      return this.createErrorResponse(404, 'SESSION_NOT_FOUND', 'Session not found');
    }

    this.store.revokeSession(sessionIdToRevoke);

    return {
      success: true,
      statusCode: 200,
      data: { success: true },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Revoke All Other Device Sessions (keeping current active)
   */
  public async revokeOtherSessions(
    userId: string,
    currentSessionId?: string
  ): Promise<ApiResponseEnvelope<{ revokedCount: number }> | ApiErrorEnvelope> {
    const revokedCount = this.store.revokeAllUserSessions(userId, currentSessionId);

    return {
      success: true,
      statusCode: 200,
      data: { revokedCount },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Helper to issue session record and cryptographic tokens
   */
  private issueSessionTokens(
    userId: string,
    role: UserRole,
    deviceId: string,
    deviceName: string,
    platform: DevicePlatform,
    clientIp: string,
    userAgent?: string
  ): { tokens: AuthTokens; session: DeviceSession } {
    const sessionId = CryptoService.randomUUID();
    const rawRefreshToken = CryptoService.generateRefreshToken();
    const refreshTokenHash = CryptoService.hashToken(rawRefreshToken);

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + this.REFRESH_TOKEN_TTL_MS).toISOString();

    const storedSession: StoredSessionRecord = {
      id: sessionId,
      userId,
      deviceId,
      deviceName,
      platform,
      ipAddress: clientIp,
      userAgent,
      refreshTokenHash,
      isRevoked: false,
      isActive: true,
      lastActiveAt: now,
      createdAt: now,
      expiresAt,
    };

    this.store.createSession(storedSession);
    void SecurityService.getInstance(this.store).registerDevice(userId, deviceId, deviceName, platform, sessionId);
    void SecurityService.getInstance(this.store).recordEvent(userId, 'SESSION_CREATED', deviceId, sessionId, { platform });

    const tokenPayload: TokenPayload = {
      sub: userId,
      sessionId,
      role,
      deviceId,
    };

    const accessToken = CryptoService.generateToken(tokenPayload, this.ACCESS_TOKEN_TTL_SEC);

    const tokens: AuthTokens = {
      accessToken,
      refreshToken: rawRefreshToken,
      tokenType: 'Bearer',
      expiresIn: this.ACCESS_TOKEN_TTL_SEC,
    };

    const publicSession: DeviceSession = {
      id: sessionId,
      userId,
      deviceId,
      deviceName,
      platform,
      ipAddress: clientIp,
      userAgent,
      isActive: true,
      lastActiveAt: now,
      createdAt: now,
      expiresAt,
    };

    return { tokens, session: publicSession };
  }

  private createErrorResponse(
    statusCode: number,
    code: string,
    message: string,
    details?: Array<{ field?: string; message: string }>
  ): ApiErrorEnvelope {
    return {
      success: false,
      statusCode,
      error: {
        code,
        message,
        details,
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `err_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }
}
