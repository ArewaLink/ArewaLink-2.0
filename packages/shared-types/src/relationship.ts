import {
  RelationshipStatus,
  ReportCategory,
  ReportStatus,
  PresenceStatus,
  UserRole,
} from './enums.ts';

export interface UserRelationship {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: RelationshipStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ContactSummary {
  id: string; // relationship id
  userId: string;
  handle: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  statusMessage?: string;
  role: UserRole;
  isVerified: boolean;
  relationshipStatus: RelationshipStatus;
  phoneNumber?: string; // filtered based on privacy rules
  presence?: {
    status: PresenceStatus;
    lastSeenAt?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface DiscoverableUser {
  userId: string;
  handle: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  statusMessage?: string;
  role: UserRole;
  isVerified: boolean;
  relationshipStatus: RelationshipStatus;
  phoneNumber?: string; // only if privacy settings allow
  lastSeenAt?: string; // only if privacy settings allow
}

export interface UserBlockRecord {
  id: string;
  blockerId: string;
  blockedId: string;
  reason?: string;
  createdAt: string;
  blockedUser?: {
    userId: string;
    handle: string;
    fullName: string;
    avatarUrl?: string;
  };
}

export interface UserReportRecord {
  id: string;
  reporterId: string;
  reportedUserId: string;
  category: ReportCategory;
  explanation?: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt?: string;
  adminNotes?: string;
}

export interface SearchUsersQueryDto {
  query: string;
  limit?: number;
  page?: number;
}

export interface SendRelationshipRequestDto {
  targetUserId: string;
  note?: string;
}

export interface BlockUserDto {
  targetUserId: string;
  reason?: string;
}

export interface CreateUserReportDto {
  reportedUserId: string;
  category: ReportCategory;
  explanation?: string;
}
