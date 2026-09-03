import { AuthValidator } from '../../apps/api/src/modules/auth/auth.validator.ts';

export function testAuthValidator(): { name: string; passed: boolean; error?: string } {
  try {
    // 1. Phone number format validation
    if (!AuthValidator.isValidNigerianPhone('+2348012345678')) {
      throw new Error('Valid Nigerian +234 phone failed validation');
    }
    if (!AuthValidator.isValidNigerianPhone('08012345678')) {
      throw new Error('Valid local 080 phone failed validation');
    }
    if (AuthValidator.isValidNigerianPhone('12345')) {
      throw new Error('Invalid short phone passed validation');
    }
    if (AuthValidator.isValidNigerianPhone('not-a-number')) {
      throw new Error('Alphanumeric string passed phone validation');
    }

    // 2. Handle validation
    if (!AuthValidator.isValidHandle('amina_yusuf')) {
      throw new Error('Valid handle amina_yusuf failed');
    }
    if (!AuthValidator.isValidHandle('sadiq123')) {
      throw new Error('Valid handle sadiq123 failed');
    }
    if (AuthValidator.isValidHandle('ab')) {
      throw new Error('Too short handle passed');
    }
    if (AuthValidator.isValidHandle('invalid handle with spaces!')) {
      throw new Error('Handle with invalid chars passed');
    }

    // 3. Password Strength
    const passGood = AuthValidator.validatePassword('StrongPass2026!');
    if (!passGood.valid) {
      throw new Error(`Valid password failed check: ${passGood.reason}`);
    }

    const passShort = AuthValidator.validatePassword('short1');
    if (passShort.valid) {
      throw new Error('Short password was accepted');
    }

    const passNoNum = AuthValidator.validatePassword('allcharactersnonumbers');
    if (passNoNum.valid) {
      throw new Error('Password without digits was accepted');
    }

    // 4. Registration DTO Validation
    const regValid = AuthValidator.validateRegisterInput({
      fullName: 'Amina Yusuf',
      phoneNumber: '+234 801 234 5678',
      handle: 'amina_y',
      password: 'SecurePassword123!',
    });
    if (!regValid.valid) {
      throw new Error(`Valid registration input failed: ${JSON.stringify(regValid.errors)}`);
    }

    const regInvalid = AuthValidator.validateRegisterInput({
      fullName: '',
      phoneNumber: 'invalid-phone',
      password: '123',
    });
    if (regInvalid.valid || regInvalid.errors.length < 3) {
      throw new Error('Invalid registration payload was not caught with all expected errors');
    }

    return { name: 'Authentication Validator Suite (E.164, Handles, Password Policies)', passed: true };
  } catch (err: any) {
    return { name: 'Authentication Validator Suite', passed: false, error: err.message };
  }
}
