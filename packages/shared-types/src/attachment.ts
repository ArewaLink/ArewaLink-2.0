import { AttachmentStatus, MediaCategory } from './enums.ts';
import type { MediaVariant, MediaDeliveryDescriptor } from './media.ts';

export type { MediaVariant, MediaDeliveryDescriptor } from './media.ts';

export interface Attachment {
  id: string;
  messageId?: string | null;
  ownerId: string;
  conversationId?: string | null;
  originalFileName: string;
  sanitizedFileName: string;
  mimeType: string;
  mediaCategory: MediaCategory;
  fileExtension: string;
  fileSizeBytes: number;
  storageKey: string;
  storageDriver: 'local' | 's3';
  uploadStatus: AttachmentStatus;
  processingStatus: string;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  thumbnailUrl?: string | null;
  thumbnailStorageKey?: string | null;
  checksumSha256?: string | null;
  secureUrl: string;
  deliveryUrl?: string | null;
  cdnUrl?: string | null;
  deliveryDescriptor?: MediaDeliveryDescriptor | null;
  processedAt?: string | null;
  optimizedFileSizeBytes?: number | null;
  compressionRatio?: number | null;
  processingNotes?: string[] | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface InitUploadDTO {
  conversationId?: string;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  mediaCategory: MediaCategory;
  checksumSha256?: string;
}

export interface InitUploadResponse {
  attachmentId: string;
  uploadUrl: string;
  storageKey: string;
  expiresAt: string;
  maxSizeBytes: number;
  mediaCategory: MediaCategory;
}

export interface CompleteUploadDTO {
  attachmentId?: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  checksumSha256?: string;
  thumbnailUrl?: string;
  thumbnailStorageKey?: string;
  processingStatus?: string;
  optimizedFileSizeBytes?: number;
  compressionRatio?: number;
  processingNotes?: string[];
  deliveryUrl?: string;
}
