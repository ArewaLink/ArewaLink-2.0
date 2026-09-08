import {
  UpdateProfileDto,
  UpdatePrivacySettingsDto,
  UpdateAccountSettingsDto,
  ChangePasswordDto,
  DeactivateAccountDto,
  DeleteAccountRequestDto,
  ApiResponseEnvelope,
  ApiErrorEnvelope,
  UserProfile,
  UserPrivacySettings,
  UserAccountSettings,
  AccountDeactivationRecord,
  AccountDeletionRequestRecord,
} from '../../../../../packages/shared-types/src/index.ts';
import { UsersService } from './users.service.ts';
import { AuthGuard } from '../auth/auth.guard.ts';

export class UsersController {
  private usersService: UsersService;

  constructor(usersService?: UsersService) {
    this.usersService = usersService || new UsersService();
  }

  async getMe(authHeader?: string): Promise<ApiResponseEnvelope<UserProfile> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.usersService.getProfile(auth.user.userId);
  }

  async updateMe(
    authHeader: string | undefined,
    dto: UpdateProfileDto
  ): Promise<ApiResponseEnvelope<UserProfile> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.usersService.updateProfile(auth.user.userId, dto);
  }

  async getPrivacy(
    authHeader?: string
  ): Promise<ApiResponseEnvelope<UserPrivacySettings> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.usersService.getPrivacySettings(auth.user.userId);
  }

  async updatePrivacy(
    authHeader: string | undefined,
    dto: UpdatePrivacySettingsDto
  ): Promise<ApiResponseEnvelope<UserPrivacySettings> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.usersService.updatePrivacySettings(auth.user.userId, dto);
  }

  async getSettings(
    authHeader?: string
  ): Promise<ApiResponseEnvelope<UserAccountSettings> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.usersService.getAccountSettings(auth.user.userId);
  }

  async updateSettings(
    authHeader: string | undefined,
    dto: UpdateAccountSettingsDto
  ): Promise<ApiResponseEnvelope<UserAccountSettings> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.usersService.updateAccountSettings(auth.user.userId, dto);
  }

  async changePassword(
    authHeader: string | undefined,
    dto: ChangePasswordDto
  ): Promise<ApiResponseEnvelope<{ changed: boolean; revokedSessionsCount: number }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.usersService.changePassword(auth.user.userId, dto);
  }

  async deactivate(
    authHeader: string | undefined,
    dto: DeactivateAccountDto
  ): Promise<ApiResponseEnvelope<AccountDeactivationRecord> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.usersService.deactivateAccount(auth.user.userId, dto);
  }

  async deleteRequest(
    authHeader: string | undefined,
    dto: DeleteAccountRequestDto
  ): Promise<ApiResponseEnvelope<AccountDeletionRequestRecord> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return this.usersService.requestAccountDeletion(auth.user.userId, dto);
  }

  async checkUsernameAvailability(authHeader: string | undefined, username: string) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return {
      success: true,
      statusCode: 200,
      data: this.usersService.checkUsernameAvailability(username),
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${Math.random().toString(16).slice(2, 10)}`,
      },
    };
  }

  async claimUsername(authHeader: string | undefined, username: string) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const res = this.usersService.claimUsername(auth.user.userId, username);
    if (!res.success) {
      return {
        success: false,
        statusCode: 409,
        error: {
          code: res.errorCode || 'USERNAME_UPDATE_FAILED',
          message: res.message || 'Username could not be claimed',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${Math.random().toString(16).slice(2, 10)}`,
        },
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: res.data,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${Math.random().toString(16).slice(2, 10)}`,
      },
    };
  }

  async discoverByUsername(authHeader: string | undefined, username: string) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const target = this.usersService.getPublicUsernameProfile(username);
    if (!target) {
      return {
        success: false,
        statusCode: 404,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'No public account found for this username',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${Math.random().toString(16).slice(2, 10)}`,
        },
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: target,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${Math.random().toString(16).slice(2, 10)}`,
      },
    };
  }

  async discoverByQrPayload(authHeader: string | undefined, payload: string) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const validated = this.usersService.validateQrDiscoveryPayload(payload);
    if (!validated.valid) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'MALFORMED_QR',
          message: validated.error || 'Malformed QR payload',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${Math.random().toString(16).slice(2, 10)}`,
        },
      };
    }

    return this.discoverByUsername(authHeader, validated.username!);
  }
}

