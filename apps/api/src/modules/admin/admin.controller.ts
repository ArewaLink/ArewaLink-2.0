import { AdminPermission, ApiErrorEnvelope, ApiResponseEnvelope, AdminAuditEvent, AdminDashboardSummary, ModerationCase, ModerationCaseStatus, ModerationDecision, UserAccount, UserRole } from '../../../../../packages/shared-types/src/index.ts';
import type { DeviceSecurityRecord } from '../../../../../packages/shared-types/src/security.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { AdminService } from './admin.service.ts';

export class AdminController {
  constructor(private service = new AdminService()) {}
  private auth(header?: string) { const result = AuthGuard.authenticate(header); return result.authenticated && result.user ? result.user : undefined; }
  async permissions(header?: string): Promise<ApiResponseEnvelope<AdminPermission[]> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return { success: true, statusCode: 200, data: this.service.permissions(user.role), meta: { timestamp: new Date().toISOString(), requestId: 'admin_permissions' } }; }
  async summary(header?: string): Promise<ApiResponseEnvelope<AdminDashboardSummary> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.summary(user.userId, user.role); }
  async users(header?: string): Promise<ApiResponseEnvelope<UserAccount[]> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.listUsers(user.userId, user.role); }
  async devices(header: string | undefined, userId: string): Promise<ApiResponseEnvelope<DeviceSecurityRecord[]> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.getDevices(user.userId, user.role, userId); }
  async securityEvents(header: string | undefined, userId: string): Promise<ApiResponseEnvelope<any[]> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.getSecurityEvents(user.userId, user.role, userId); }
  async abuseEvents(header?: string): Promise<ApiResponseEnvelope<any[]> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.getAbuseEvents(user.userId, user.role); }
  async auditEvents(header?: string): Promise<ApiResponseEnvelope<AdminAuditEvent[]> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.listAuditEvents(user.role); }
  async revokeSession(header: string | undefined, sessionId: string, reason: string): Promise<ApiResponseEnvelope<{ revoked: boolean }> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.revokeSession(user.userId, user.role, sessionId, reason); }
  async transitionCase(header: string | undefined, caseId: string, status: ModerationCaseStatus): Promise<ApiResponseEnvelope<ModerationCase> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.transitionModeration(user.userId, user.role, caseId, status); }
  async decideCase(header: string | undefined, caseId: string, action: any, reason: string, expiresAt?: string): Promise<ApiResponseEnvelope<ModerationDecision> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.decideModeration(user.userId, user.role, caseId, action, reason, expiresAt); }
}