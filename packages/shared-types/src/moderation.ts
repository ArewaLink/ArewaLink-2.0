export type ModerationTargetType = 'account' | 'message' | 'conversation';
export type ModerationCategory = 'spam' | 'harassment' | 'impersonation' | 'harmful_content' | 'inappropriate_content' | 'scam' | 'privacy_violation' | 'illegal_activity' | 'other';
export type ModerationCaseStatus = 'open' | 'under_review' | 'actioned' | 'dismissed' | 'appealed' | 'resolved';
export type ModerationAction = 'none' | 'hide_content' | 'restore_content' | 'restrict_visibility' | 'temporary_restriction';
export type AppealStatus = 'submitted' | 'under_review' | 'accepted' | 'rejected' | 'resolved';

export interface ModerationReport {
  id: string;
  reporterId: string;
  targetType: ModerationTargetType;
  targetId: string;
  category: ModerationCategory;
  reason?: string;
  status: ModerationCaseStatus;
  caseId: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface ModerationCase {
  id: string;
  reportIds: string[];
  targetType: ModerationTargetType;
  targetId: string;
  status: ModerationCaseStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ModerationDecision {
  id: string;
  caseId: string;
  actorId: string;
  action: ModerationAction;
  reason: string;
  createdAt: string;
  expiresAt?: string;
}

export interface ModerationEvidenceReference {
  id: string;
  caseId: string;
  targetType: ModerationTargetType;
  targetId: string;
  attachmentId?: string;
  capturedAt: string;
}

export interface ModerationAppeal {
  id: string;
  caseId: string;
  appellantId: string;
  reason: string;
  status: AppealStatus;
  createdAt: string;
  resolvedAt?: string;
  resolutionReason?: string;
}

export interface ModerationContentAction {
  targetType: ModerationTargetType;
  targetId: string;
  action: ModerationAction;
  expiresAt?: string;
  updatedAt: string;
}