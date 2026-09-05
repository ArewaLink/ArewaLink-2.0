import { StorageProvider, StorageDriverType, StorageObjectMetadata, StoredObject } from './storage.interface.ts';
import { CryptoService } from '../auth/crypto.service.ts';

export interface S3Config {
  region?: string;
  bucket?: string;
  accessKey?: string;
  secretKey?: string;
  endpoint?: string;
}

export class S3StorageProvider implements StorageProvider {
  public readonly driver: StorageDriverType = 's3';
  private config: S3Config;
  private fallbackStore = new Map<string, { data: Buffer; mimeType: string; size: number; lastModified: Date }>();

  constructor(config: S3Config = {}) {
    this.config = {
      region: config.region || process.env.S3_REGION || 'eu-west-1',
      bucket: config.bucket || process.env.S3_BUCKET || 'arewalink-media',
      accessKey: config.accessKey || process.env.S3_ACCESS_KEY,
      secretKey: config.secretKey || process.env.S3_SECRET_KEY,
      endpoint: config.endpoint,
    };
  }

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

    // S3 Mock / Client integration
    this.fallbackStore.set(safeKey, {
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
    const item = this.fallbackStore.get(safeKey);
    if (!item) return null;
    return {
      data: item.data,
      mimeType: item.mimeType,
      size: item.size,
    };
  }

  async deleteObject(key: string): Promise<boolean> {
    const safeKey = this.sanitizeKey(key);
    return this.fallbackStore.delete(safeKey);
  }

  async getSignedUrl(key: string, expiresInSeconds: number = 3600): Promise<string> {
    const safeKey = this.sanitizeKey(key);
    const bucket = this.config.bucket;
    const region = this.config.region;
    const expiresAt = Date.now() + expiresInSeconds * 1000;
    const signature = CryptoService.sha256(`${bucket}:${safeKey}:${expiresAt}:${this.config.secretKey || 'dev_secret'}`);
    return `https://${bucket}.s3.${region}.amazonaws.com/${safeKey}?X-Amz-Expires=${expiresInSeconds}&X-Amz-Signature=${signature}`;
  }

  async exists(key: string): Promise<boolean> {
    const safeKey = this.sanitizeKey(key);
    return this.fallbackStore.has(safeKey);
  }
}
