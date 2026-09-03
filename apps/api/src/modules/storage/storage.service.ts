import { StorageProvider, StorageDriverType, StoredObject, StorageObjectMetadata } from './storage.interface.ts';
import { LocalStorageProvider } from './local-storage.provider.ts';
import { S3StorageProvider } from './s3-storage.provider.ts';
import { APP_CONSTANTS } from '../../../../../packages/config/src/constants.ts';
import { MediaCategory } from '../../../../../packages/shared-types/src/index.ts';

export interface FileValidationResult {
  isValid: boolean;
  error?: string;
  sanitizedFileName?: string;
  detectedMimeType?: string;
}

export class StorageService {
  private static instance: StorageService;
  private provider: StorageProvider;

  constructor(driver?: StorageDriverType) {
    const activeDriver = driver || (process.env.STORAGE_DRIVER as StorageDriverType) || 'local';
    if (activeDriver === 's3' && process.env.S3_BUCKET) {
      this.provider = new S3StorageProvider();
    } else {
      this.provider = new LocalStorageProvider(process.env.STORAGE_LOCAL_PATH || './uploads');
    }
  }

  public static getInstance(): StorageService {
    if (!StorageService.instance) {
      StorageService.instance = new StorageService();
    }
    return StorageService.instance;
  }

  public getProvider(): StorageProvider {
    return this.provider;
  }

  /**
   * Sanitizes user-provided filename to prevent path traversal, script injection, and unsafe extensions
   */
  public sanitizeFileName(rawFileName: string): string {
    if (!rawFileName || typeof rawFileName !== 'string') {
      return 'attachment_file';
    }

    // 1. Remove path delimiters and null characters
    let clean = rawFileName
      .replace(/[\/\\]/g, '_')
      .replace(/\0/g, '')
      .replace(/[\x00-\x1F\x7F]/g, '')
      .trim();

    // 2. Reject or sanitize directory traversal tokens
    clean = clean.replace(/\.\.+/g, '.');

    // 3. Extract base and extension
    const lastDotIndex = clean.lastIndexOf('.');
    let baseName = lastDotIndex !== -1 ? clean.substring(0, lastDotIndex) : clean;
    let ext = lastDotIndex !== -1 ? clean.substring(lastDotIndex + 1).toLowerCase() : '';

    // 4. Block dangerous executable extensions
    const dangerousExtensions = [
      'exe', 'bat', 'cmd', 'sh', 'bash', 'php', 'phtml', 'py', 'pl', 'cgi',
      'js', 'ts', 'jsx', 'tsx', 'html', 'htm', 'vbs', 'scr', 'msi', 'jar',
      'com', 'apk', 'bin', 'dll', 'so', 'dylib'
    ];

    if (dangerousExtensions.includes(ext)) {
      ext = 'bin'; // Defang executable extension
    }

    // Clean base name: keep alphanumeric, dashes, underscores
    baseName = baseName.replace(/[^a-zA-Z0-9_\-\s]/g, '').replace(/\s+/g, '_').substring(0, 80);
    if (!baseName) {
      baseName = 'attachment';
    }

    return ext ? `${baseName}.${ext}` : baseName;
  }

  /**
   * Generates scoped, tenant-safe storage key
   * e.g., users/{userId}/conversations/{conversationId}/{attachmentId}_{sanitizedName}
   */
  public generateScopedStorageKey(
    userId: string,
    attachmentId: string,
    sanitizedFileName: string,
    conversationId?: string | null,
    category: MediaCategory = MediaCategory.FILE
  ): string {
    const safeUser = userId.replace(/[^a-zA-Z0-9_\-]/g, '');
    const safeAttachmentId = attachmentId.replace(/[^a-zA-Z0-9_\-]/g, '');
    const safeFile = sanitizedFileName.replace(/[^a-zA-Z0-9_\-\.]/g, '_');

    if (category === MediaCategory.AVATAR) {
      return `users/${safeUser}/avatars/${safeAttachmentId}_${safeFile}`;
    }

    if (conversationId) {
      const safeConv = conversationId.replace(/[^a-zA-Z0-9_\-]/g, '');
      return `users/${safeUser}/conversations/${safeConv}/${safeAttachmentId}_${safeFile}`;
    }

    return `users/${safeUser}/media/${category}/${safeAttachmentId}_${safeFile}`;
  }

  /**
   * Validates file upload metadata and limits before storing
   */
  public validateUploadMetadata(
    originalFileName: string,
    mimeType: string,
    fileSizeBytes: number,
    category: MediaCategory
  ): FileValidationResult {
    // 1. Check size limits
    if (fileSizeBytes <= 0) {
      return { isValid: false, error: 'File size must be greater than 0 bytes' };
    }

    let maxSize = APP_CONSTANTS.MAX_ATTACHMENT_SIZE_BYTES;
    if (category === MediaCategory.IMAGE) maxSize = APP_CONSTANTS.MAX_IMAGE_SIZE_BYTES;
    else if (category === MediaCategory.VIDEO) maxSize = APP_CONSTANTS.MAX_VIDEO_SIZE_BYTES;
    else if (category === MediaCategory.AUDIO) maxSize = APP_CONSTANTS.MAX_AUDIO_SIZE_BYTES;
    else if (category === MediaCategory.DOCUMENT) maxSize = APP_CONSTANTS.MAX_DOCUMENT_SIZE_BYTES;

    if (fileSizeBytes > maxSize) {
      return {
        isValid: false,
        error: `File size (${(fileSizeBytes / (1024 * 1024)).toFixed(2)} MB) exceeds limit of ${(maxSize / (1024 * 1024)).toFixed(2)} MB for ${category}`,
      };
    }

    // 2. Validate MIME type
    const normalizedMime = (mimeType || '').toLowerCase().trim();
    let isAllowed = false;

    if (category === MediaCategory.IMAGE) {
      isAllowed = (APP_CONSTANTS.ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedMime);
    } else if (category === MediaCategory.VIDEO) {
      isAllowed = (APP_CONSTANTS.ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(normalizedMime);
    } else if (category === MediaCategory.AUDIO) {
      isAllowed = (APP_CONSTANTS.ALLOWED_AUDIO_MIME_TYPES as readonly string[]).includes(normalizedMime);
    } else if (category === MediaCategory.DOCUMENT) {
      isAllowed = (APP_CONSTANTS.ALLOWED_DOC_MIME_TYPES as readonly string[]).includes(normalizedMime);
    } else if (category === MediaCategory.AVATAR) {
      isAllowed = (APP_CONSTANTS.ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedMime);
    } else if (category === MediaCategory.FILE) {
      // General files allowed if within size and not executable MIME
      const blockedMimes = ['application/x-msdownload', 'application/x-sh', 'text/javascript', 'application/x-executable'];
      isAllowed = !blockedMimes.includes(normalizedMime);
    }

    if (!isAllowed) {
      return { isValid: false, error: `MIME type '${mimeType}' is not permitted for category '${category}'` };
    }

    const sanitizedFileName = this.sanitizeFileName(originalFileName);

    return {
      isValid: true,
      sanitizedFileName,
      detectedMimeType: normalizedMime,
    };
  }

  /**
   * Verifies file signature / magic bytes against declared MIME type
   */
  public verifyMagicBytes(buffer: Buffer, declaredMimeType: string): boolean {
    if (!buffer || buffer.length < 4) return true; // Minimal check if too small for signature

    const mime = declaredMimeType.toLowerCase();

    // JPEG: FF D8 FF
    if (mime === 'image/jpeg') {
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }

    // PNG: 89 50 4E 47
    if (mime === 'image/png') {
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    }

    // GIF: 47 49 46 38 ('GIF8')
    if (mime === 'image/gif') {
      return buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38;
    }

    // PDF: 25 50 44 46 ('%PDF')
    if (mime === 'application/pdf') {
      return buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
    }

    // WEBP: RIFF....WEBP
    if (mime === 'image/webp') {
      const isRiff = buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46;
      if (!isRiff || buffer.length < 12) return false;
      return buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50;
    }

    return true; // Pass through other media types
  }

  /**
   * Put Object in storage
   */
  async putObject(key: string, data: Buffer | Uint8Array, mimeType: string): Promise<StorageObjectMetadata> {
    return this.provider.putObject(key, data, mimeType);
  }

  /**
   * Get Object from storage
   */
  async getObject(key: string): Promise<StoredObject | null> {
    return this.provider.getObject(key);
  }

  /**
   * Delete Object from storage
   */
  async deleteObject(key: string): Promise<boolean> {
    return this.provider.deleteObject(key);
  }

  /**
   * Generate Signed URL for secure access
   */
  async getSignedUrl(key: string, expiresInSeconds: number = 3600): Promise<string> {
    return this.provider.getSignedUrl(key, expiresInSeconds);
  }

  /**
   * Check if object exists
   */
  async exists(key: string): Promise<boolean> {
    return this.provider.exists(key);
  }
}
