import {
  RegisterDto,
  LoginDto,
  UpdateProfileDto,
  UpdatePrivacySettingsDto,
  UpdateAccountSettingsDto,
  ChangePasswordDto,
  DeactivateAccountDto,
  DeleteAccountRequestDto,
  PrivacyVisibility,
  ThemePreference,
  LanguagePreference,
} from '../../../../../packages/shared-types/src/index.ts';

export interface ValidationErrorDetail {
  field?: string;
  message: string;
}

export class AuthValidator {
  /**
   * Validates standard Nigerian phone numbers (+234XXXXXXXXXX or 080/081/090/070/091XXXXXXXX)
   */
  public static isValidNigerianPhone(phone: string): boolean {
    if (!phone) return false;
    const cleaned = phone.replace(/[\s\-()]/g, '');
    // Standard international: +234 followed by 10 digits
    const e164Pattern = /^\+234[789][01]\d{8}$/;
    // Local format: 070, 080, 081, 090, 091 followed by 8 digits (11 digits total)
    const localPattern = /^0[789][01]\d{8}$/;
    return e164Pattern.test(cleaned) || localPattern.test(cleaned);
  }

  /**
   * Validates handle/username: 3-30 chars, alphanumeric and underscores only
   */
  public static isValidHandle(handle: string): boolean {
    if (!handle) return false;
    return /^[a-zA-Z0-9_]{3,30}$/.test(handle);
  }

  /**
   * Validates email format if provided
   */
  public static isValidEmail(email: string): boolean {
    if (!email) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  /**
   * Validates password strength:
   * Minimum 8 characters, at least 1 letter and at least 1 number
   */
  public static validatePassword(password: string): { valid: boolean; reason?: string } {
    if (!password || password.length < 8) {
      return { valid: false, reason: 'Password must be at least 8 characters in length' };
    }
    if (password.length > 128) {
      return { valid: false, reason: 'Password cannot exceed 128 characters' };
    }
    if (!/[A-Za-z]/.test(password)) {
      return { valid: false, reason: 'Password must contain at least one letter' };
    }
    if (!/\d/.test(password)) {
      return { valid: false, reason: 'Password must contain at least one numeric digit' };
    }
    return { valid: true };
  }

  /**
   * Validates Registration Payload
   */
  public static validateRegisterInput(dto: RegisterDto): {
    valid: boolean;
    errors: ValidationErrorDetail[];
  } {
    const errors: ValidationErrorDetail[] = [];

    // Full name
    if (!dto.fullName || dto.fullName.trim().length < 2) {
      errors.push({ field: 'fullName', message: 'Full name must be at least 2 characters' });
    } else if (dto.fullName.length > 100) {
      errors.push({ field: 'fullName', message: 'Full name cannot exceed 100 characters' });
    }

    // Phone Number
    if (!dto.phoneNumber) {
      errors.push({ field: 'phoneNumber', message: 'Phone number is required' });
    } else if (!this.isValidNigerianPhone(dto.phoneNumber)) {
      errors.push({
        field: 'phoneNumber',
        message: 'Invalid phone number format. Please provide a valid Nigerian mobile number (e.g. +234 801 234 5678 or 08012345678)',
      });
    }

    // Optional Handle
    if (dto.handle && !this.isValidHandle(dto.handle)) {
      errors.push({
        field: 'handle',
        message: 'Handle must be 3-30 characters and contain only letters, numbers, and underscores',
      });
    }

    // Optional Email
    if (dto.email && !this.isValidEmail(dto.email)) {
      errors.push({ field: 'email', message: 'Invalid email address format' });
    }

    // Password
    const passwordCheck = this.validatePassword(dto.password);
    if (!passwordCheck.valid) {
      errors.push({ field: 'password', message: passwordCheck.reason || 'Invalid password' });
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validates Login Payload
   */
  public static validateLoginInput(dto: LoginDto): {
    valid: boolean;
    errors: ValidationErrorDetail[];
  } {
    const errors: ValidationErrorDetail[] = [];

    if (!dto.identifier || dto.identifier.trim().length === 0) {
      errors.push({ field: 'identifier', message: 'Phone number, handle, or email is required' });
    }

    if (!dto.password || dto.password.length === 0) {
      errors.push({ field: 'password', message: 'Password is required' });
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validates Profile Update Payload
   */
  public static validateProfileUpdate(dto: UpdateProfileDto): {
    valid: boolean;
    errors: ValidationErrorDetail[];
  } {
    const errors: ValidationErrorDetail[] = [];

    if (dto.fullName !== undefined) {
      if (dto.fullName.trim().length < 2) {
        errors.push({ field: 'fullName', message: 'Full name must be at least 2 characters' });
      } else if (dto.fullName.length > 100) {
        errors.push({ field: 'fullName', message: 'Full name cannot exceed 100 characters' });
      }
    }

    if (dto.bio !== undefined && dto.bio.length > 300) {
      errors.push({ field: 'bio', message: 'Bio cannot exceed 300 characters' });
    }

    if (dto.statusMessage !== undefined && dto.statusMessage.length > 160) {
      errors.push({ field: 'statusMessage', message: 'Status message cannot exceed 160 characters' });
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validates Privacy Settings Payload
   */
  public static validatePrivacyUpdate(dto: UpdatePrivacySettingsDto): {
    valid: boolean;
    errors: ValidationErrorDetail[];
  } {
    const errors: ValidationErrorDetail[] = [];
    const validVisibilities = Object.values(PrivacyVisibility);

    if (dto.phoneNumberVisibility && !validVisibilities.includes(dto.phoneNumberVisibility)) {
      errors.push({ field: 'phoneNumberVisibility', message: 'Invalid phone number visibility option' });
    }
    if (dto.lastSeenVisibility && !validVisibilities.includes(dto.lastSeenVisibility)) {
      errors.push({ field: 'lastSeenVisibility', message: 'Invalid last seen visibility option' });
    }
    if (dto.onlineStatusVisibility && !validVisibilities.includes(dto.onlineStatusVisibility)) {
      errors.push({ field: 'onlineStatusVisibility', message: 'Invalid online status visibility option' });
    }
    if (dto.profilePhotoVisibility && !validVisibilities.includes(dto.profilePhotoVisibility)) {
      errors.push({ field: 'profilePhotoVisibility', message: 'Invalid profile photo visibility option' });
    }
    if (dto.whoCanAddToGroups && !validVisibilities.includes(dto.whoCanAddToGroups)) {
      errors.push({ field: 'whoCanAddToGroups', message: 'Invalid group invite visibility option' });
    }
    if (dto.whoCanCallMe && !validVisibilities.includes(dto.whoCanCallMe)) {
      errors.push({ field: 'whoCanCallMe', message: 'Invalid call permission option' });
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validates Account Settings Payload
   */
  public static validateAccountSettingsUpdate(dto: UpdateAccountSettingsDto): {
    valid: boolean;
    errors: ValidationErrorDetail[];
  } {
    const errors: ValidationErrorDetail[] = [];
    const validThemes = Object.values(ThemePreference);
    const validLanguages = Object.values(LanguagePreference);

    if (dto.themePreference && !validThemes.includes(dto.themePreference)) {
      errors.push({ field: 'themePreference', message: 'Invalid theme preference' });
    }
    if (dto.languagePreference && !validLanguages.includes(dto.languagePreference)) {
      errors.push({ field: 'languagePreference', message: 'Invalid language preference' });
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validates Password Change
   */
  public static validateChangePassword(dto: ChangePasswordDto): {
    valid: boolean;
    errors: ValidationErrorDetail[];
  } {
    const errors: ValidationErrorDetail[] = [];

    if (!dto.currentPassword) {
      errors.push({ field: 'currentPassword', message: 'Current password is required' });
    }

    const newPassCheck = this.validatePassword(dto.newPassword);
    if (!newPassCheck.valid) {
      errors.push({ field: 'newPassword', message: newPassCheck.reason || 'Invalid new password' });
    }

    if (dto.currentPassword && dto.newPassword && dto.currentPassword === dto.newPassword) {
      errors.push({ field: 'newPassword', message: 'New password must be different from current password' });
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validates Account Deactivation
   */
  public static validateDeactivateAccount(dto: DeactivateAccountDto): {
    valid: boolean;
    errors: ValidationErrorDetail[];
  } {
    const errors: ValidationErrorDetail[] = [];

    if (!dto.password) {
      errors.push({ field: 'password', message: 'Password is required to confirm deactivation' });
    }
    if (dto.reason && dto.reason.length > 500) {
      errors.push({ field: 'reason', message: 'Reason cannot exceed 500 characters' });
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validates Account Deletion Request
   */
  public static validateDeleteAccountRequest(dto: DeleteAccountRequestDto): {
    valid: boolean;
    errors: ValidationErrorDetail[];
  } {
    const errors: ValidationErrorDetail[] = [];

    if (!dto.password) {
      errors.push({ field: 'password', message: 'Password is required to confirm deletion' });
    }
    if (dto.confirmationPhrase !== 'DELETE MY ACCOUNT') {
      errors.push({ field: 'confirmationPhrase', message: 'Confirmation phrase must be "DELETE MY ACCOUNT"' });
    }
    if (dto.reason && dto.reason.length > 500) {
      errors.push({ field: 'reason', message: 'Reason cannot exceed 500 characters' });
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

