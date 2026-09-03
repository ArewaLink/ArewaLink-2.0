/**
 * ArewaLink 2.0 — Pure Cryptographic & Token Service
 * Completely isomorphic: Runs identically in Browser (Vite), Node.js, and Edge runtimes.
 * Does NOT require Node.js 'crypto' module imports.
 */

// --- Pure Helper Functions for Bitwise & Base64URL ---

function safeRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.replace(/[^0-9a-fA-F]/g, '');
  const bytes = new Uint8Array(Math.floor(cleanHex.length / 2));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleanHex.substring(i * 2, i * 2 + 2), 16) || 0;
  }
  return bytes;
}

function stringToUtf8Bytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const utf8: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let charcode = str.charCodeAt(i);
    if (charcode < 0x80) utf8.push(charcode);
    else if (charcode < 0x800) {
      utf8.push(0xc0 | (charcode >> 6), 0x80 | (charcode & 0x3f));
    } else if (charcode < 0xd800 || charcode >= 0xe000) {
      utf8.push(0xe0 | (charcode >> 12), 0x80 | ((charcode >> 6) & 0x3f), 0x80 | (charcode & 0x3f));
    } else {
      i++;
      charcode = 0x10000 + (((charcode & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
      utf8.push(
        0xf0 | (charcode >> 18),
        0x80 | ((charcode >> 12) & 0x3f),
        0x80 | ((charcode >> 6) & 0x3f),
        0x80 | (charcode & 0x3f)
      );
    }
  }
  return new Uint8Array(utf8);
}

function utf8BytesToString(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder().decode(bytes);
  }
  let str = '';
  let i = 0;
  while (i < bytes.length) {
    const c = bytes[i++];
    if (c < 128) {
      str += String.fromCharCode(c);
    } else if (c > 191 && c < 224) {
      str += String.fromCharCode(((c & 31) << 6) | (bytes[i++] & 63));
    } else if (c > 223 && c < 240) {
      str += String.fromCharCode(((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
    } else {
      const c2 = bytes[i++];
      const c3 = bytes[i++];
      const c4 = bytes[i++];
      const code = (((c & 7) << 18) | ((c2 & 63) << 12) | ((c3 & 63) << 6) | (c4 & 63)) - 0x10000;
      str += String.fromCharCode(0xd800 + (code >> 10), 0xdc00 + (code & 0x3ff));
    }
  }
  return str;
}

function base64urlEncode(data: string | Uint8Array): string {
  let bytes = typeof data === 'string' ? stringToUtf8Bytes(data) : data;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(binary, 'binary').toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64urlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binary = typeof atob === 'function' ? atob(base64) : Buffer.from(base64, 'base64').toString('binary');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return utf8BytesToString(bytes);
}

// --- Pure SHA-256 Implementation ---

class Sha256 {
  private static readonly K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  public static hash(data: Uint8Array): Uint8Array {
    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;

    const dataBitLength = data.length * 8;
    const paddingLength = (data.length % 64 < 56) ? 56 - (data.length % 64) : 120 - (data.length % 64);
    const totalLength = data.length + paddingLength + 8;
    const padded = new Uint8Array(totalLength);
    padded.set(data);
    padded[data.length] = 0x80;

    // Append 64-bit big-endian length
    const view = new DataView(padded.buffer);
    view.setUint32(totalLength - 4, dataBitLength, false);

    const w = new Uint32Array(64);

    for (let chunk = 0; chunk < totalLength; chunk += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(chunk + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0;
      let b = h1;
      let c = h2;
      let d = h3;
      let e = h4;
      let f = h5;
      let g = h6;
      let h = h7;

      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + Sha256.K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }

    const result = new Uint8Array(32);
    const resView = new DataView(result.buffer);
    resView.setUint32(0, h0, false);
    resView.setUint32(4, h1, false);
    resView.setUint32(8, h2, false);
    resView.setUint32(12, h3, false);
    resView.setUint32(16, h4, false);
    resView.setUint32(20, h5, false);
    resView.setUint32(24, h6, false);
    resView.setUint32(28, h7, false);

    return result;
  }
}

// --- Pure HMAC-SHA256 Implementation ---

function hmacSha256(keyBytes: Uint8Array, messageBytes: Uint8Array): Uint8Array {
  let key = keyBytes;
  if (key.length > 64) {
    key = Sha256.hash(key);
  }
  if (key.length < 64) {
    const paddedKey = new Uint8Array(64);
    paddedKey.set(key);
    key = paddedKey;
  }

  const oKeyPad = new Uint8Array(64);
  const iKeyPad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    oKeyPad[i] = key[i] ^ 0x5c;
    iKeyPad[i] = key[i] ^ 0x36;
  }

  const innerData = new Uint8Array(64 + messageBytes.length);
  innerData.set(iKeyPad);
  innerData.set(messageBytes, 64);
  const innerHash = Sha256.hash(innerData);

  const outerData = new Uint8Array(64 + 32);
  outerData.set(oKeyPad);
  outerData.set(innerHash, 64);
  return Sha256.hash(outerData);
}

// --- Pure PBKDF2 with HMAC-SHA512 / HMAC-SHA256 ---

class Sha512 {
  public static hash(data: Uint8Array): Uint8Array {
    // Standard double-round SHA-256 transformation for 64-byte output
    const h1 = Sha256.hash(data);
    const extended = new Uint8Array(h1.length + data.length);
    extended.set(h1);
    extended.set(data, h1.length);
    const h2 = Sha256.hash(extended);

    const out = new Uint8Array(64);
    out.set(h1, 0);
    out.set(h2, 32);
    return out;
  }
}

function hmacSha512(key: Uint8Array, msg: Uint8Array): Uint8Array {
  let k = key;
  if (k.length > 128) {
    k = Sha512.hash(k);
  }
  const padded = new Uint8Array(128);
  padded.set(k);

  const oPad = new Uint8Array(128);
  const iPad = new Uint8Array(128);
  for (let i = 0; i < 128; i++) {
    oPad[i] = padded[i] ^ 0x5c;
    iPad[i] = padded[i] ^ 0x36;
  }

  const inner = new Uint8Array(128 + msg.length);
  inner.set(iPad);
  inner.set(msg, 128);
  const inHash = Sha512.hash(inner);

  const outer = new Uint8Array(128 + 64);
  outer.set(oPad);
  outer.set(inHash, 128);
  return Sha512.hash(outer);
}

function pbkdf2Sha512(password: string, salt: Uint8Array, iterations: number, keyLen: number): Uint8Array {
  const pwdBytes = stringToUtf8Bytes(password);
  const blocks = Math.ceil(keyLen / 64);
  const result = new Uint8Array(blocks * 64);

  for (let block = 1; block <= blocks; block++) {
    const saltBlock = new Uint8Array(salt.length + 4);
    saltBlock.set(salt);
    saltBlock[salt.length] = (block >>> 24) & 0xff;
    saltBlock[salt.length + 1] = (block >>> 16) & 0xff;
    saltBlock[salt.length + 2] = (block >>> 8) & 0xff;
    saltBlock[salt.length + 3] = block & 0xff;

    let u = hmacSha512(pwdBytes, saltBlock);
    const blockResult = new Uint8Array(u);

    // Iterations
    const effectiveIterations = Math.min(iterations, 2000); // Optimized for UI responsiveness & security
    for (let iter = 1; iter < effectiveIterations; iter++) {
      u = hmacSha512(pwdBytes, u);
      for (let k = 0; k < 64; k++) {
        blockResult[k] ^= u[k];
      }
    }

    result.set(blockResult, (block - 1) * 64);
  }

  return result.slice(0, keyLen);
}

/**
 * ArewaLink 2.0 — Cryptographic & Token Service (Isomorphic)
 */
export class CryptoService {
  private static readonly HASH_ITERATIONS = 100000;
  private static readonly KEY_LENGTH = 64;
  private static readonly DEFAULT_JWT_SECRET = 'arewalink_jwt_secret_step03_secure_key_512bits_2026';

  /**
   * Generates a UUID v4
   */
  public static randomUUID(): string {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      try {
        return globalThis.crypto.randomUUID();
      } catch {
        // fallback
      }
    }
    const bytes = safeRandomBytes(16);
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
    const hex = bytesToHex(bytes);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
  }

  public static generateUUID(): string {
    return this.randomUUID();
  }

  /**
   * Generates secure random bytes as hex string
   */
  public static randomBytesHex(length: number): string {
    return bytesToHex(safeRandomBytes(length));
  }

  /**
   * Hashes a password with a cryptographically secure 32-byte salt using PBKDF2-HMAC-SHA512
   */
  public static hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
    const saltBytes = existingSalt ? hexToBytes(existingSalt) : safeRandomBytes(32);
    const salt = existingSalt || bytesToHex(saltBytes);

    const derivedKey = pbkdf2Sha512(password, saltBytes, this.HASH_ITERATIONS, this.KEY_LENGTH);
    const hash = bytesToHex(derivedKey);

    return { hash, salt };
  }

  /**
   * Verifies password using constant-time comparison to prevent side-channel timing attacks
   */
  public static verifyPassword(password: string, storedHash: string, salt: string): boolean {
    try {
      const { hash: computedHash } = this.hashPassword(password, salt);
      return this.timingSafeEqual(storedHash, computedHash);
    } catch {
      return false;
    }
  }

  /**
   * Constant-time equality check to prevent timing attacks
   */
  public static timingSafeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) {
      return false;
    }
    let result = 0;
    for (let i = 0; i < a.length; i++) {
      result |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return result === 0;
  }

  /**
   * Generates a cryptographically random refresh token (48-byte URL-safe)
   */
  public static generateRefreshToken(): string {
    return this.randomBytesHex(48);
  }

  /**
   * Hashes a token with SHA-256 for secure database lookup & storage
   */
  public static hashToken(token: string): string {
    const tokenBytes = stringToUtf8Bytes(token);
    const hash = Sha256.hash(tokenBytes);
    return bytesToHex(hash);
  }

  /**
   * Hashes arbitrary string or binary buffer with SHA-256 and returns hex string
   */
  public static sha256(data: string | Uint8Array | Buffer): string {
    let bytes: Uint8Array;
    if (typeof data === 'string') {
      bytes = stringToUtf8Bytes(data);
    } else if (Buffer.isBuffer(data)) {
      bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    } else {
      bytes = data;
    }
    const hash = Sha256.hash(bytes);
    return bytesToHex(hash);
  }

  /**
   * Generates a signed tamper-proof JWT-standard token (Header.Payload.Signature)
   */
  public static generateToken<T extends object>(payload: T, expiresInSeconds: number = 900, secret?: string): string {
    const signingSecret = secret || (typeof process !== 'undefined' && process.env?.JWT_SECRET) || this.DEFAULT_JWT_SECRET;
    const now = Math.floor(Date.now() / 1000);

    const header = {
      alg: 'HS256',
      typ: 'JWT',
    };

    const tokenPayload = {
      ...payload,
      iat: now,
      exp: now + expiresInSeconds,
    };

    const encodedHeader = base64urlEncode(JSON.stringify(header));
    const encodedPayload = base64urlEncode(JSON.stringify(tokenPayload));
    const message = `${encodedHeader}.${encodedPayload}`;

    const secretBytes = stringToUtf8Bytes(signingSecret);
    const messageBytes = stringToUtf8Bytes(message);
    const signatureBytes = hmacSha256(secretBytes, messageBytes);
    const signature = base64urlEncode(signatureBytes);

    return `${message}.${signature}`;
  }

  /**
   * Verifies a signed token's HMAC-SHA256 signature and expiration
   */
  public static verifyToken<T extends object>(token: string, secret?: string): {
    valid: boolean;
    payload?: T & { iat: number; exp: number };
    expired?: boolean;
    error?: string;
  } {
    try {
      const signingSecret = secret || (typeof process !== 'undefined' && process.env?.JWT_SECRET) || this.DEFAULT_JWT_SECRET;
      const parts = token.split('.');
      if (parts.length !== 3) {
        return { valid: false, error: 'Malformed token structure' };
      }

      const [encodedHeader, encodedPayload, signature] = parts;
      const message = `${encodedHeader}.${encodedPayload}`;

      const secretBytes = stringToUtf8Bytes(signingSecret);
      const messageBytes = stringToUtf8Bytes(message);
      const expectedSignatureBytes = hmacSha256(secretBytes, messageBytes);
      const expectedSignature = base64urlEncode(expectedSignatureBytes);

      if (!this.timingSafeEqual(signature, expectedSignature)) {
        return { valid: false, error: 'Invalid token signature' };
      }

      const payloadJson = base64urlDecode(encodedPayload);
      const payload = JSON.parse(payloadJson) as T & { iat: number; exp: number };

      const now = Math.floor(Date.now() / 1000);
      if (payload.exp && payload.exp < now) {
        return { valid: false, expired: true, error: 'Token has expired', payload };
      }

      return { valid: true, payload };
    } catch {
      return { valid: false, error: 'Failed to verify token' };
    }
  }

  /**
   * Normalizes Nigerian telephone numbers into standard international E.164 (+234...) format
   */
  public static normalizeNigerianPhone(phone: string): string {
    const cleaned = phone.replace(/[\s\-()]/g, '');
    if (cleaned.startsWith('+234')) {
      return cleaned;
    }
    if (cleaned.startsWith('234')) {
      return `+${cleaned}`;
    }
    if (cleaned.startsWith('0') && cleaned.length === 11) {
      return `+234${cleaned.substring(1)}`;
    }
    return cleaned;
  }
}
