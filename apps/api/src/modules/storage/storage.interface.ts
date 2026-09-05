export type StorageDriverType = 'local' | 's3';

export interface StorageObjectMetadata {
  key: string;
  size: number;
  mimeType: string;
  lastModified?: Date;
  etag?: string;
}

export interface StoredObject {
  data: Buffer;
  mimeType: string;
  size: number;
}

export interface StorageProvider {
  readonly driver: StorageDriverType;
  putObject(key: string, data: Buffer | Uint8Array, mimeType: string): Promise<StorageObjectMetadata>;
  getObject(key: string): Promise<StoredObject | null>;
  deleteObject(key: string): Promise<boolean>;
  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
  exists(key: string): Promise<boolean>;
}
