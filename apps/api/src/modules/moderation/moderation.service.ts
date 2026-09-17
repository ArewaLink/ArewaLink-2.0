import { ApiErrorEnvelope, ApiResponseEnvelope, ModerationAction, ModerationAppeal, ModerationCase, ModerationCaseStatus, ModerationCategory, ModerationDecision, ModerationEvidenceReference, ModerationReport, ModerationTargetType, UserRole } from '../../../../../packages/shared-types/src/index.ts';
import { AuthStore } from '../auth/auth.store.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { AbuseControlService, ABUSE_POLICIES } from '../abuse/abuse.service.ts';
import { InMemoryModerationRepository, ModerationRepository } from './moderation.repository.ts';
import { PostgresModerationRepository } from './postgres-moderation.repository.ts';

const CATEGORIES = new Set<ModerationCategory>(['spam','harassment','impersonation','harmful_content','inappropriate_content','scam','privacy_violation','illegal_activity','other']);
const TRANSITIONS: Record<ModerationCaseStatus, ModerationCaseStatus[]> = { open: ['under_review','dismissed'], under_review: ['actioned','dismissed'], actioned: ['appealed','resolved'], dismissed: ['appealed','resolved'], appealed: ['under_review','resolved'], resolved: [] };
const PRIVILEGED = new Set([UserRole.MODERATOR, UserRole.ADMIN, UserRole.SUPER_ADMIN]);

export class ModerationService {
  private abuse = new AbuseControlService();
  constructor(private store: AuthStore = AuthStore.getInstance(), private repository: ModerationRepository = process.env.MODERATION_REPOSITORY === 'postgres' ? new PostgresModerationRepository() : new InMemoryModerationRepository()) {}

  public async submitReport(reporterId: string, targetType: ModerationTargetType, targetId: string, category: ModerationCategory, reason?: string): Promise<ApiResponseEnvelope<ModerationReport> | ApiErrorEnvelope> {
    if (!CATEGORIES.has(category)) return this.error(400, 'INVALID_MODERATION_CATEGORY', 'Unsupported moderation category.');
    if (!this.targetExists(targetType, targetId)) return this.error(404, 'MODERATION_TARGET_NOT_FOUND', 'Moderation target not found.');
    const duplicate = await this.repository.findDuplicateReport(reporterId, targetType, targetId);
    if (duplicate) return this.error(409, 'DUPLICATE_MODERATION_REPORT', 'You already have an active report for this target.');
    const report: ModerationReport = { id: CryptoService.randomUUID(), reporterId, targetType, targetId, category, reason, status: 'open', caseId: CryptoService.randomUUID(), createdAt: new Date().toISOString() };
    const result = await this.repository.createReport(report);
    this.abuse.check(ABUSE_POLICIES.messageSend, { accountId: reporterId, resourceId: targetId });
    return this.success(result, 201);
  }

  public async transitionCase(caseId: string, actorId: string, actorRole: UserRole, status: ModerationCaseStatus): Promise<ApiResponseEnvelope<ModerationCase> | ApiErrorEnvelope> {
    if (!PRIVILEGED.has(actorRole)) return this.error(403, 'MODERATOR_REQUIRED', 'A privileged moderation role is required.');
    const current = await this.repository.getCase(caseId);
    if (!current || !TRANSITIONS[current.status].includes(status)) return this.error(409, 'INVALID_MODERATION_TRANSITION', 'Moderation case transition is not allowed.');
    return this.success((await this.repository.updateCase(caseId, status, new Date().toISOString()))!);
  }

  public async decide(caseId: string, actorId: string, actorRole: UserRole, action: ModerationAction, reason: string, expiresAt?: string): Promise<ApiResponseEnvelope<ModerationDecision> | ApiErrorEnvelope> {
    if (!PRIVILEGED.has(actorRole)) return this.error(403, 'MODERATOR_REQUIRED', 'A privileged moderation role is required.');
    const current = await this.repository.getCase(caseId);
    if (!current || !['under_review','appealed'].includes(current.status)) return this.error(409, 'CASE_NOT_REVIEWABLE', 'Moderation case is not reviewable.');
    if (action === 'temporary_restriction' && (!expiresAt || expiresAt <= new Date().toISOString())) return this.error(400, 'INVALID_ACTION_EXPIRY', 'Temporary moderation actions require a future expiry.');
    const decision: ModerationDecision = { id: CryptoService.randomUUID(), caseId, actorId, action, reason, createdAt: new Date().toISOString(), expiresAt };
    await this.repository.addDecision(decision);
    await this.repository.updateCase(caseId, 'actioned', decision.createdAt);
    return this.success(decision, 201);
  }

  public async setVisibility(caseId: string, actorId: string, actorRole: UserRole, targetType: ModerationTargetType, targetId: string, action: ModerationAction, expiresAt?: string): Promise<ApiResponseEnvelope<{ action: ModerationAction }> | ApiErrorEnvelope> {
    if (!PRIVILEGED.has(actorRole)) return this.error(403, 'MODERATOR_REQUIRED', 'A privileged moderation role is required.');
    const current = await this.repository.getCase(caseId);
    if (!current || current.targetType !== targetType || current.targetId !== targetId) return this.error(404, 'MODERATION_TARGET_NOT_FOUND', 'Moderation case target mismatch.');
    if (expiresAt && expiresAt <= new Date().toISOString()) return this.error(400, 'INVALID_ACTION_EXPIRY', 'Visibility action expiry must be in the future.');
    await this.repository.setAction({ targetType, targetId, action, expiresAt, updatedAt: new Date().toISOString() });
    return this.success({ action });
  }

  public async isVisible(targetType: ModerationTargetType, targetId: string): Promise<boolean> { const action = await this.repository.getAction(targetType, targetId); return !action || !['hide_content','restrict_visibility'].includes(action.action) || (!!action.expiresAt && action.expiresAt <= new Date().toISOString()); }

  public async addEvidence(caseId: string, actorId: string, actorRole: UserRole, targetType: ModerationTargetType, targetId: string, attachmentId?: string): Promise<ApiResponseEnvelope<ModerationEvidenceReference> | ApiErrorEnvelope> { if (!PRIVILEGED.has(actorRole)) return this.error(403, 'MODERATOR_REQUIRED', 'A privileged moderation role is required.'); const current = await this.repository.getCase(caseId); if (!current || current.targetType !== targetType || current.targetId !== targetId) return this.error(404, 'MODERATION_TARGET_NOT_FOUND', 'Evidence target mismatch.'); return this.success(await this.repository.addEvidence({ id: CryptoService.randomUUID(), caseId, targetType, targetId, attachmentId, capturedAt: new Date().toISOString() }), 201); }

  public async appeal(caseId: string, appellantId: string, reason: string): Promise<ApiResponseEnvelope<ModerationAppeal> | ApiErrorEnvelope> { const current = await this.repository.getCase(caseId); if (!current || current.status !== 'actioned') return this.error(409, 'CASE_NOT_APPEALABLE', 'Only actioned cases can be appealed.'); if (await this.repository.findActiveAppeal(caseId, appellantId)) return this.error(409, 'DUPLICATE_ACTIVE_APPEAL', 'An active appeal already exists.'); const appeal: ModerationAppeal = { id: CryptoService.randomUUID(), caseId, appellantId, reason, status: 'submitted', createdAt: new Date().toISOString() }; await this.repository.createAppeal(appeal); await this.repository.updateCase(caseId, 'appealed', appeal.createdAt); return this.success(appeal, 201); }

  public async resolveAppeal(appealId: string, actorRole: UserRole, status: 'accepted' | 'rejected', reason: string): Promise<ApiResponseEnvelope<ModerationAppeal> | ApiErrorEnvelope> { if (!PRIVILEGED.has(actorRole)) return this.error(403, 'MODERATOR_REQUIRED', 'A privileged moderation role is required.'); const result = await this.repository.resolveAppeal(appealId, status, reason, new Date().toISOString()); return result ? this.success(result) : this.error(409, 'APPEAL_NOT_ACTIVE', 'Appeal is not active.'); }

  public async safetySignal(targetType: ModerationTargetType, targetId: string): Promise<number> { return Math.min(100, (await this.repository.countConfirmedReports(targetType, targetId)) * 10); }
  private targetExists(targetType: ModerationTargetType, targetId: string): boolean { if (targetType === 'account') return !!this.store.findAccountById(targetId); if (targetType === 'message') return !!this.store.getMessageById(targetId); if (targetType === 'conversation') return !!this.store.getConversationById(targetId, targetId); return false; }
  private success<T>(data: T, statusCode = 200): ApiResponseEnvelope<T> { return { success: true, statusCode, data, meta: { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` } }; }
  private error(statusCode: number, code: string, message: string): ApiErrorEnvelope { return { success: false, statusCode, error: { code, message }, meta: { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` } }; }
}