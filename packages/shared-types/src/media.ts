export enum MediaType {
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  DOCUMENT = 'document',
  FILE = 'file',
}

export enum MediaProcessingStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export interface MediaValidationResult {
  isValid: boolean;
  mediaType?: MediaType;
  normalizedMimeType?: string;
  fileSizeBytes?: number;
  error?: string;
}

export interface MediaProcessingResult {
  mediaType: MediaType;
  processingStatus: MediaProcessingStatus;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  optimizedFileSizeBytes?: number | null;
  compressionRatio?: number | null;
  thumbnailStorageKey?: string | null;
  thumbnailUrl?: string | null;
  processingNotes: string[];
}

export interface MediaVariant {
  role: 'original' | 'thumbnail' | 'optimized';
  storageKey: string;
  url: string;
  mimeType?: string;
  width?: number | null;
  height?: number | null;
  sizeBytes?: number | null;
  compressionRatio?: number | null;
}

export interface MediaDeliveryDescriptor {
  provider: 'local' | 's3';
  downloadUrl: string;
  streamUrl?: string | null;
  variants: MediaVariant[];
  requiresSignedUrl: boolean;
  generatedAt: string;
}
