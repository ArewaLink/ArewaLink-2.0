import {
  UserProfile,
  UserPrivacySettings,
  UserAccountSettings,
  UpdateProfileDto,
  UpdatePrivacySettingsDto,
  UpdateAccountSettingsDto,
  ChangePasswordDto,
  DeactivateAccountDto,
  DeleteAccountRequestDto,
  AccountDeactivationRecord,
  AccountDeletionRequestRecord,
  ApiResponseEnvelope,
  ApiErrorEnvelope,
} from '../../../../../packages/shared-types/src/index.ts';
import { AuthStore } from '../auth/auth.store.ts';
import { AuthValidator } from '../auth/auth.validator.ts';
import { CryptoService } from '../auth/crypto.service.ts';

export class UsersService {
  private store: AuthStore;

  constructor(store?: AuthStore) {
    this.store = store || AuthStore.getInstance();
  }

  /**
   * Retrieves profile for an authenticated user
   */
  public async getProfile(userId: string): Promise<ApiResponseEnvelope<UserProfile> | ApiErrorEnvelope> {
    const profile = this.store.findProfileByUserId(userId);
    if (!profile) {
      return {
        success: false,
        statusCode: 404,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User profile not found',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: profile,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Updates profile fields safely
   */
  public async updateProfile(
    userId: string,
    dto: UpdateProfileDto
  ): Promise<ApiResponseEnvelope<UserProfile> | ApiErrorEnvelope> {
    const validation = AuthValidator.validateProfileUpdate(dto);
    if (!validation.valid) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Invalid profile data provided',
          details: validation.errors,
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    const updated = this.store.updateProfile(userId, {
      ...(dto.fullName ? { fullName: dto.fullName.trim() } : {}),
      ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
      ...(dto.statusMessage !== undefined ? { statusMessage: dto.statusMessage } : {}),
      ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
      ...(dto.privacy ? { privacy: dto.privacy as any } : {}),
      ...(dto.settings ? { settings: dto.settings as any } : {}),
    });

    if (!updated) {
      return {
        success: false,
        statusCode: 404,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User profile not found',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: updated,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Retrieves privacy visibility settings for a user
   */
  public async getPrivacySettings(
    userId: string
  ): Promise<ApiResponseEnvelope<UserPrivacySettings> | ApiErrorEnvelope> {
    const privacy = this.store.getPrivacySettings(userId);
    if (!privacy) {
      return {
        success: false,
        statusCode: 404,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User privacy settings not found',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: privacy,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Updates user privacy settings
   */
  public async updatePrivacySettings(
    userId: string,
    dto: UpdatePrivacySettingsDto
  ): Promise<ApiResponseEnvelope<UserPrivacySettings> | ApiErrorEnvelope> {
    const validation = AuthValidator.validatePrivacyUpdate(dto);
    if (!validation.valid) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Invalid privacy settings data',
          details: validation.errors,
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    const updated = this.store.updatePrivacySettings(userId, dto);
    if (!updated) {
      return {
        success: false,
        statusCode: 404,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User profile not found',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: updated,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Retrieves application & account preferences
   */
  public async getAccountSettings(
    userId: string
  ): Promise<ApiResponseEnvelope<UserAccountSettings> | ApiErrorEnvelope> {
    const settings = this.store.getAccountSettings(userId);
    return {
      success: true,
      statusCode: 200,
      data: settings,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Updates application & account preferences
   */
  public async updateAccountSettings(
    userId: string,
    dto: UpdateAccountSettingsDto
  ): Promise<ApiResponseEnvelope<UserAccountSettings> | ApiErrorEnvelope> {
    const validation = AuthValidator.validateAccountSettingsUpdate(dto);
    if (!validation.valid) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Invalid account settings data',
          details: validation.errors,
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    const updated = this.store.updateAccountSettings(userId, dto);
    return {
      success: true,
      statusCode: 200,
      data: updated,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Changes account password securely with old password validation
   */
  public async changePassword(
    userId: string,
    dto: ChangePasswordDto
  ): Promise<ApiResponseEnvelope<{ changed: boolean; revokedSessionsCount: number }> | ApiErrorEnvelope> {
    const validation = AuthValidator.validateChangePassword(dto);
    if (!validation.valid) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Invalid password change payload',
          details: validation.errors,
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    const result = this.store.changePassword(userId, dto.currentPassword, dto.newPassword);
    if (!result.success) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: result.error || 'Password update failed',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    // Revoke all other sessions on password change for security
    const revokedSessionsCount = this.store.revokeAllUserSessions(userId);

    return {
      success: true,
      statusCode: 200,
      data: {
        changed: true,
        revokedSessionsCount,
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Deactivates an account with password verification and reason logging
   */
  public async deactivateAccount(
    userId: string,
    dto: DeactivateAccountDto
  ): Promise<ApiResponseEnvelope<AccountDeactivationRecord> | ApiErrorEnvelope> {
    const validation = AuthValidator.validateDeactivateAccount(dto);
    if (!validation.valid) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Invalid deactivation request data',
          details: validation.errors,
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    const result = this.store.deactivateAccount(userId, dto.password, dto.reason);
    if (!result.success || !result.record) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'DEACTIVATION_FAILED',
          message: result.error || 'Could not deactivate account',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.record,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  /**
   * Submits an irreversible account deletion request with grace period
   */
  public async requestAccountDeletion(
    userId: string,
    dto: DeleteAccountRequestDto
  ): Promise<ApiResponseEnvelope<AccountDeletionRequestRecord> | ApiErrorEnvelope> {
    const validation = AuthValidator.validateDeleteAccountRequest(dto);
    if (!validation.valid) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Invalid deletion request data',
          details: validation.errors,
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    const result = this.store.requestAccountDeletion(
      userId,
      dto.password,
      dto.confirmationPhrase,
      dto.reason
    );

    if (!result.success || !result.record) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'DELETION_REQUEST_FAILED',
          message: result.error || 'Could not schedule account deletion',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: `req_${CryptoService.randomBytesHex(6)}`,
        },
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.record,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: `req_${CryptoService.randomBytesHex(6)}`,
      },
    };
  }

  public normalizeUsername(username: string): string {
    return this.store.normalizeUsername(username);
  }

  public checkUsernameAvailability(username: string): { available: boolean; normalized: string; reason?: 'AVAILABLE' | 'USERNAME_TAKEN' | 'RESERVED_USERNAME' | 'INVALID_USERNAME' } {
    return this.store.checkUsernameAvailability(username);
  }

  public claimUsername(userId: string, username: string): {
    success: boolean;
    data?: { userId: string; username: string; normalized: string };
    errorCode?: 'ACCOUNT_NOT_FOUND' | 'INVALID_USERNAME' | 'RESERVED_USERNAME' | 'USERNAME_TAKEN';
    message?: string;
  } {
    return this.store.claimUsername(userId, username);
  }

  public getPublicUsernameProfile(username: string) {
    return this.store.getPublicUsernameProfile(username);
  }

  public generateQrDiscoveryPayload(username: string): string {
    return this.store.generateQrDiscoveryPayload(username);
  }

  public validateQrDiscoveryPayload(payload: string): { valid: boolean; username?: string; normalized?: string; error?: string } {
    return this.store.validateQrDiscoveryPayload(payload);
  }
}

