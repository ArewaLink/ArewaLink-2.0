import { StorageProvider, StorageDriverType, StorageObjectMetadata, StoredObject } from './storage.interface.ts';
import { CryptoService } from '../auth/crypto.service.ts';

export class LocalStorageProvider implements StorageProvider {
  public readonly driver: StorageDriverType = 'local';
  private storageMap = new Map<string, { data: Buffer; mimeType: string; size: number; lastModified: Date }>();
  private basePath: string;

  constructor(basePath: string = './uploads') {
    this.basePath = basePath;
  }

  /**
   * Sanitizes key and prevents path traversal
   */
  private sanitizeKey(key: string): string {
    const normalized = key.replace(/\\/g, '/').replace(/\/\//g, '/');
    if (normalized.includes('..') || normalized.startsWith('/') || normalized.includes('\0')) {
      throw new Error('SECURITY_VIOLATION: Path traversal or invalid key detected');
    }
    return normalized;
  }

  async putObject(key: string, data: Buffer | Uint8Array, mimeType: string): Promise<StorageObjectMetadata> {
    const safeKey = this.sanitizeKey(key);
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const now = new Date();

    this.storageMap.set(safeKey, {
      data: buffer,
      mimeType,
      size: buffer.length,
      lastModified: now,
    });

    return {
      key: safeKey,
      size: buffer.length,
      mimeType,
      lastModified: now,
      etag: CryptoService.sha256(buffer.toString('binary')),
    };
  }

  async getObject(key: string): Promise<StoredObject | null> {
    const safeKey = this.sanitizeKey(key);
    const item = this.storageMap.get(safeKey);
    if (!item) {
      return null;
    }
    return {
      data: item.data,
      mimeType: item.mimeType,
      size: item.size,
    };
  }

  async deleteObject(key: string): Promise<boolean> {
    const safeKey = this.sanitizeKey(key);
    return this.storageMap.delete(safeKey);
  }

  async getSignedUrl(key: string, expiresInSeconds: number = 3600): Promise<string> {
    const safeKey = this.sanitizeKey(key);
    const expiresAt = Date.now() + expiresInSeconds * 1000;
    const token = CryptoService.sha256(`${safeKey}:${expiresAt}:${process.env.JWT_SECRET || 'arewalink_secret'}`);
    return `/api/v1/media/stream?key=${encodeURIComponent(safeKey)}&expires=${expiresAt}&signature=${token}`;
  }

  async exists(key: string): Promise<boolean> {
    const safeKey = this.sanitizeKey(key);
    return this.storageMap.has(safeKey);
  }
}
