import { StatusLifecycle, StatusType, StatusVisibility } from './enums.ts';

/**
 * Standard Heritage Modernism Status Background Themes
 */
export const STATUS_APPROVED_BACKGROUNDS = [
  { id: 'deep-forest', label: 'Deep Forest', color: '#0F5A38', textColor: '#FFFFFF' },
  { id: 'kano-indigo', label: 'Kano Indigo', color: '#101E2E', textColor: '#FFFFFF' },
  { id: 'sahel-earth', label: 'Sahel Earth', color: '#2B1E12', textColor: '#FFFFFF' },
  { id: 'royal-noir', label: 'Arewa Noir', color: '#161E1A', textColor: '#D4AF37' },
  { id: 'crimson-clay', label: 'Crimson Clay', color: '#3A1916', textColor: '#FFFFFF' },
  { id: 'emerald-night', label: 'Emerald Night', color: '#083320', textColor: '#F0F4F2' },
] as const;

export interface StatusUserSummary {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl?: string;
}

export interface Status {
  id: string;
  userId: string;
  type: StatusType;
  content?: string;
  mediaId?: string;
  mediaUrl?: string;
  mediaMimeType?: string;
  mediaThumbnailUrl?: string;
  mediaDuration?: number;
  backgroundColor?: string;
  textColor?: string;
  fontStyle?: string;
  visibility: StatusVisibility;
  lifecycle: StatusLifecycle;
  allowedUserIds?: string[];
  excludedUserIds?: string[];
  audienceSnapshotAt?: string;
  expiresAt: string;
  publishedAt?: string;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
  isExpired: boolean;
  viewsCount: number;
  reactionsCount: number;
  user?: StatusUserSummary;
  hasViewed?: boolean;
  viewerReaction?: string;
}

export interface StatusView {
  id: string;
  statusId: string;
  viewerId: string;
  viewedAt: string;
  createdAt: string;
  viewer?: StatusUserSummary;
}

export interface StatusReaction {
  id: string;
  statusId: string;
  userId: string;
  reaction: string;
  createdAt: string;
  updatedAt: string;
  user?: StatusUserSummary;
}

export interface CreateStatusDTO {
  type: StatusType;
  content?: string;
  mediaId?: string;
  mediaUrl?: string;
  mediaMimeType?: string;
  mediaThumbnailUrl?: string;
  mediaDuration?: number;
  backgroundColor?: string;
  textColor?: string;
  fontStyle?: string;
  visibility?: StatusVisibility;
  allowedUserIds?: string[];
  excludedUserIds?: string[];
}

export interface StatusFeedUserGroup {
  user: StatusUserSummary;
  statuses: Status[];
  hasUnseen: boolean;
  lastUpdatedAt: string;
}

export interface StatusFeedResponse {
  myStatus?: StatusFeedUserGroup;
  recentUpdates: StatusFeedUserGroup[];
  viewedUpdates: StatusFeedUserGroup[];
  totalActiveCount: number;
}

export interface StatusReplyDTO {
  content: string;
}

export interface StatusReactionDTO {
  reaction: string;
}

export type ReactStatusDTO = StatusReactionDTO;
export type ReplyStatusDTO = StatusReplyDTO;

export interface StatusViewersResponse {
  statusId: string;
  viewsCount: number;
  views: StatusView[];
}
