import { AdminAuditEvent, AdminDashboardSummary, AdminPermission, ApiErrorEnvelope, ApiResponseEnvelope, ModerationAppeal, ModerationCase, ModerationCaseStatus, ModerationDecision, ModerationReport, UserAccount, UserRole } from '../../../../../packages/shared-types/src/index.ts';
import type { DeviceSecurityRecord } from '../../../../../packages/shared-types/src/security.ts';
import { AuthStore } from '../auth/auth.store.ts';
import { AuthService } from '../auth/auth.service.ts';
import { AbuseControlService } from '../abuse/abuse.service.ts';
import { SecurityService } from '../security/security.service.ts';
import { ModerationService } from '../moderation/moderation.service.ts';
import { AdminRepository, InMemoryAdminRepository } from './admin.repository.ts';
import { PostgresAdminRepository } from './postgres-admin.repository.ts';
import { CryptoService } from '../auth/crypto.service.ts';

const PERMISSIONS: Record<string, AdminPermission[]> = {
  [UserRole.ADMIN]: ['users.read','sessions.read','sessions.revoke','security.events.read','abuse.events.read','moderation.read','moderation.decide','moderation.appeal.read','moderation.appeal.resolve','content.restrict','content.restore','admin.audit.read'],
  [UserRole.SUPER_ADMIN]: ['users.read','sessions.read','sessions.revoke','security.events.read','abuse.events.read','moderation.read','moderation.decide','moderation.appeal.read','moderation.appeal.resolve','content.restrict','content.restore','admin.audit.read'],
  [UserRole.MODERATOR]: ['moderation.read','moderation.decide','moderation.appeal.read','moderation.appeal.resolve','content.restrict','content.restore'],
};

export class AdminService {
  constructor(private store: AuthStore = AuthStore.getInstance(), private repository: AdminRepository = process.env.ADMIN_REPOSITORY === 'postgres' ? new PostgresAdminRepository() : new InMemoryAdminRepository(), private security = SecurityService.getInstance(store), private abuse = new AbuseControlService(), private moderation = new ModerationService(store)) {}

  public hasPermission(role: UserRole, permission: AdminPermission): boolean { return PERMISSIONS[role]?.includes(permission) === true; }
  public permissions(role: UserRole): AdminPermission[] { return [...(PERMISSIONS[role] || [])]; }

  public async listUsers(adminId: string, role: UserRole): Promise<ApiResponseEnvelope<UserAccount[]> | ApiErrorEnvelope> { if (!this.hasPermission(role, 'users.read')) return this.denied(); return this.success(await this.audit(adminId, role, 'users.list', 'users', undefined, 'allowed') && this.store.listAccounts()); }
  public async getDevices(adminId: string, role: UserRole, userId: string): Promise<ApiResponseEnvelope<DeviceSecurityRecord[]> | ApiErrorEnvelope> { if (!this.hasPermission(role, 'sessions.read')) return this.denied(); return this.success(await this.security.listDevices(userId).then(response => response.data || [])); }
  public async getSecurityEvents(adminId: string, role: UserRole, userId: string): Promise<ApiResponseEnvelope<any[]> | ApiErrorEnvelope> { if (!this.hasPermission(role, 'security.events.read')) return this.denied(); return this.success((await this.security.listEvents(userId)).data || []); }
  public async getAbuseEvents(adminId: string, role: UserRole, userId?: string): Promise<ApiResponseEnvelope<any[]> | ApiErrorEnvelope> { if (!this.hasPermission(role, 'abuse.events.read')) return this.denied(); return this.success(await this.abuse.listEvents(userId)); }
  public async listAuditEvents(role: UserRole): Promise<ApiResponseEnvelope<AdminAuditEvent[]> | ApiErrorEnvelope> { if (!this.hasPermission(role, 'admin.audit.read')) return this.denied(); return this.success(await this.repository.listAuditEvents()); }
  public async revokeSession(adminId: string, role: UserRole, sessionId: string, reason: string): Promise<ApiResponseEnvelope<{ revoked: boolean }> | ApiErrorEnvelope> { if (!this.hasPermission(role, 'sessions.revoke')) return this.denied(); const session = this.store.findSessionById(sessionId); if (!session) return this.error(404, 'SESSION_NOT_FOUND', 'Session not found.'); const revoked = this.store.revokeSession(sessionId); await this.audit(adminId, role, 'session.revoke', 'session', sessionId, revoked ? 'allowed' : 'failed', reason); return this.success({ revoked }); }
  public async transitionModeration(adminId: string, role: UserRole, caseId: string, status: ModerationCaseStatus): Promise<ApiResponseEnvelope<ModerationCase> | ApiErrorEnvelope> { if (!this.hasPermission(role, 'moderation.decide')) return this.denied(); const result = await this.moderation.transitionCase(caseId, adminId, role, status); await this.audit(adminId, role, 'moderation.transition', 'moderation_case', caseId, result.success ? 'allowed' : 'failed'); return result; }
  public async decideModeration(adminId: string, role: UserRole, caseId: string, action: any, reason: string, expiresAt?: string): Promise<ApiResponseEnvelope<ModerationDecision> | ApiErrorEnvelope> { if (!this.hasPermission(role, 'moderation.decide')) return this.denied(); const result = await this.moderation.decide(caseId, adminId, role, action, reason, expiresAt); await this.audit(adminId, role, 'moderation.decide', 'moderation_case', caseId, result.success ? 'allowed' : 'failed', reason); return result; }
  public async summary(adminId: string, role: UserRole): Promise<ApiResponseEnvelope<AdminDashboardSummary> | ApiErrorEnvelope> { if (!this.hasPermission(role, 'users.read')) return this.denied(); const users = this.store.listAccounts(); return this.success({ activeUsers: users.filter(user => user.status === 'active').length, openModerationCases: 0, recentSecurityEvents: (await this.security.listEvents(adminId)).data?.length || 0, recentAbuseEvents: (await this.abuse.listEvents()).length }); }
  private async audit(adminId: string, role: UserRole, action: string, targetType: string, targetId: string | undefined, outcome: 'allowed' | 'denied' | 'failed', reason?: string) { return this.repository.addAuditEvent({ id: CryptoService.randomUUID(), adminId, adminRole: role, permission: (action.startsWith('moderation') ? 'moderation.decide' : action.startsWith('session') ? 'sessions.revoke' : 'users.read') as AdminPermission, action, targetType, targetId, outcome, reason, occurredAt: new Date().toISOString() }); }
  private success<T>(data: T): ApiResponseEnvelope<T> { return { success: true, statusCode: 200, data, meta: { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` } }; }
  private denied(): ApiErrorEnvelope { return this.error(403, 'ADMIN_PERMISSION_REQUIRED', 'The requested administrative permission is not granted.'); }
  private error(statusCode: number, code: string, message: string): ApiErrorEnvelope { return { success: false, statusCode, error: { code, message }, meta: { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` } }; }
}