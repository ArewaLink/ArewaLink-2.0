import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';

export function testCryptoService(): { name: string; passed: boolean; error?: string } {
  try {
    // 1. Password Hashing & Verification
    const password = 'ArewaLinkSecurePassword2026!';
    const { hash, salt } = CryptoService.hashPassword(password);

    if (!hash || hash.length !== 128) {
      throw new Error(`Invalid hash length: expected 128 hex chars, got ${hash?.length}`);
    }

    if (!salt || salt.length !== 64) {
      throw new Error(`Invalid salt length: expected 64 hex chars, got ${salt?.length}`);
    }

    const isValid = CryptoService.verifyPassword(password, hash, salt);
    if (!isValid) {
      throw new Error('Valid password failed verification check');
    }

    const isInvalid = CryptoService.verifyPassword('WrongPassword123!', hash, salt);
    if (isInvalid) {
      throw new Error('Incorrect password was falsely accepted');
    }

    // 2. JWT Generation & Verification
    const payload = { sub: 'user_12345', role: 'admin', sessionId: 'sess_abc' };
    const token = CryptoService.generateToken(payload, 3600);

    const verified = CryptoService.verifyToken<typeof payload>(token);
    if (!verified.valid || !verified.payload) {
      throw new Error('Valid JWT token failed verification');
    }

    if (verified.payload.sub !== 'user_12345' || verified.payload.role !== 'admin') {
      throw new Error('JWT payload mismatch');
    }

    // Tampered Token Test
    const parts = token.split('.');
    const tamperedToken = `${parts[0]}.${parts[1]}.tampered_signature_bytes`;
    const tamperedCheck = CryptoService.verifyToken(tamperedToken);
    if (tamperedCheck.valid) {
      throw new Error('Tampered token was falsely accepted');
    }

    // 3. Refresh Token & SHA-256 Hashing
    const rawRefreshToken = CryptoService.generateRefreshToken();
    const tokenHash = CryptoService.hashToken(rawRefreshToken);
    if (!tokenHash || tokenHash.length !== 64) {
      throw new Error('Invalid SHA-256 token hash length');
    }

    // 4. Nigerian Phone Normalization
    const n1 = CryptoService.normalizeNigerianPhone('08012345678');
    const n2 = CryptoService.normalizeNigerianPhone('+234 801 234 5678');
    const n3 = CryptoService.normalizeNigerianPhone('2348012345678');

    if (n1 !== '+2348012345678' || n2 !== '+2348012345678' || n3 !== '+2348012345678') {
      throw new Error(`Nigerian phone normalization failed: n1=${n1}, n2=${n2}, n3=${n3}`);
    }

    return { name: 'Crypto & Token Cryptography Suite (PBKDF2-SHA512, JWT, SHA-256)', passed: true };
  } catch (err: any) {
    return { name: 'Crypto & Token Cryptography Suite', passed: false, error: err.message };
  }
}
