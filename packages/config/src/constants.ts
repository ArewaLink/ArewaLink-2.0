/**
 * Centralized System Constants
 */

export const APP_CONSTANTS = {
  NAME: 'ArewaLink',
  VERSION: '2.0.0',
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
  MAX_MESSAGE_LENGTH: 4000,
  MAX_GROUP_MEMBERS: 1000,
  TYPING_TIMEOUT_MS: 4000,
  PRESENCE_HEARTBEAT_INTERVAL_MS: 30000,
  PRESENCE_TTL_SECONDS: 60,
  MAX_ATTACHMENT_SIZE_BYTES: 25 * 1024 * 1024, // 25MB
  MAX_IMAGE_SIZE_BYTES: 15 * 1024 * 1024, // 15MB
  MAX_VIDEO_SIZE_BYTES: 50 * 1024 * 1024, // 50MB
  MAX_AUDIO_SIZE_BYTES: 20 * 1024 * 1024, // 20MB
  MAX_DOCUMENT_SIZE_BYTES: 25 * 1024 * 1024, // 25MB
  ALLOWED_IMAGE_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  ALLOWED_VIDEO_MIME_TYPES: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska'],
  ALLOWED_AUDIO_MIME_TYPES: ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/webm'],
  ALLOWED_DOC_MIME_TYPES: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'text/csv',
  ] as const,
  ALLOWED_FILE_MIME_TYPES: [
    'application/octet-stream',
    'application/zip',
    'application/gzip',
    'text/csv',
    'text/plain',
  ] as const,
} as const;
