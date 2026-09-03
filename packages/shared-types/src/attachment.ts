import { AttachmentStatus, MediaCategory } from './enums.ts';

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
}
