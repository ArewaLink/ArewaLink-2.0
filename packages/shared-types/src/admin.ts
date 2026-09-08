export type AdminPermission =
  | 'users.read'
  | 'sessions.read'
  | 'sessions.revoke'
  | 'security.events.read'
  | 'abuse.events.read'
  | 'moderation.read'
  | 'moderation.decide'
  | 'moderation.appeal.read'
  | 'moderation.appeal.resolve'
  | 'content.restrict'
  | 'content.restore'
  | 'admin.audit.read';

export interface AdminAuditEvent {
  id: string;
  adminId: string;
  adminRole: string;
  permission: AdminPermission;
  action: string;
  targetType?: string;
  targetId?: string;
  outcome: 'allowed' | 'denied' | 'failed';
  reason?: string;
  occurredAt: string;
}

export interface AdminDashboardSummary {
  activeUsers: number;
  openModerationCases: number;
  recentSecurityEvents: number;
  recentAbuseEvents: number;
}