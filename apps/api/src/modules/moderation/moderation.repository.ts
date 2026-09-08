import { AppealStatus, ModerationAppeal, ModerationCase, ModerationCaseStatus, ModerationCategory, ModerationContentAction, ModerationDecision, ModerationEvidenceReference, ModerationReport, ModerationTargetType } from '../../../../../packages/shared-types/src/index.ts';

export interface ModerationRepository {
  createReport(report: ModerationReport): Promise<ModerationReport>;
  findDuplicateReport(reporterId: string, targetType: ModerationTargetType, targetId: string): Promise<ModerationReport | undefined>;
  getCase(caseId: string): Promise<ModerationCase | undefined>;
  updateCase(caseId: string, status: ModerationCaseStatus, at: string): Promise<ModerationCase | undefined>;
  addDecision(decision: ModerationDecision): Promise<ModerationDecision>;
  addEvidence(evidence: ModerationEvidenceReference): Promise<ModerationEvidenceReference>;
  getAction(targetType: ModerationTargetType, targetId: string): Promise<ModerationContentAction | undefined>;
  setAction(action: ModerationContentAction): Promise<ModerationContentAction>;
  createAppeal(appeal: ModerationAppeal): Promise<ModerationAppeal>;
  findActiveAppeal(caseId: string, appellantId: string): Promise<ModerationAppeal | undefined>;
  resolveAppeal(id: string, status: AppealStatus, reason: string, at: string): Promise<ModerationAppeal | undefined>;
  countConfirmedReports(targetType: ModerationTargetType, targetId: string): Promise<number>;
}

export class InMemoryModerationRepository implements ModerationRepository {
  private reports = new Map<string, ModerationReport>();
  private cases = new Map<string, ModerationCase>();
  private decisions = new Map<string, ModerationDecision>();
  private evidence = new Map<string, ModerationEvidenceReference>();
  private actions = new Map<string, ModerationContentAction>();
  private appeals = new Map<string, ModerationAppeal>();
  async createReport(report: ModerationReport) { this.reports.set(report.id, structuredClone(report)); const current = this.cases.get(report.caseId); if (current) { current.reportIds.push(report.id); current.updatedAt = report.createdAt; } else this.cases.set(report.caseId, { id: report.caseId, reportIds: [report.id], targetType: report.targetType, targetId: report.targetId, status: 'open', createdAt: report.createdAt, updatedAt: report.createdAt }); return structuredClone(report); }
  async findDuplicateReport(reporterId: string, targetType: ModerationTargetType, targetId: string) { const report = [...this.reports.values()].find(item => item.reporterId === reporterId && item.targetType === targetType && item.targetId === targetId && !['resolved', 'dismissed'].includes(item.status)); return report ? structuredClone(report) : undefined; }
  async getCase(caseId: string) { const item = this.cases.get(caseId); return item ? structuredClone(item) : undefined; }
  async updateCase(caseId: string, status: ModerationCaseStatus, at: string) { const item = this.cases.get(caseId); if (!item) return undefined; item.status = status; item.updatedAt = at; this.cases.set(caseId, item); for (const reportId of item.reportIds) { const report = this.reports.get(reportId); if (report) { report.status = status; report.resolvedAt = ['resolved', 'dismissed'].includes(status) ? at : report.resolvedAt; this.reports.set(reportId, report); } } return structuredClone(item); }
  async addDecision(decision: ModerationDecision) { this.decisions.set(decision.id, structuredClone(decision)); return structuredClone(decision); }
  async addEvidence(item: ModerationEvidenceReference) { this.evidence.set(item.id, structuredClone(item)); return structuredClone(item); }
  async getAction(targetType: ModerationTargetType, targetId: string) { const item = this.actions.get(`${targetType}:${targetId}`); return item ? structuredClone(item) : undefined; }
  async setAction(action: ModerationContentAction) { this.actions.set(`${action.targetType}:${action.targetId}`, structuredClone(action)); return structuredClone(action); }
  async createAppeal(appeal: ModerationAppeal) { this.appeals.set(appeal.id, structuredClone(appeal)); return structuredClone(appeal); }
  async findActiveAppeal(caseId: string, appellantId: string) { const item = [...this.appeals.values()].find(appeal => appeal.caseId === caseId && appeal.appellantId === appellantId && !['accepted', 'rejected', 'resolved'].includes(appeal.status)); return item ? structuredClone(item) : undefined; }
  async resolveAppeal(id: string, status: AppealStatus, reason: string, at: string) { const item = this.appeals.get(id); if (!item || ['accepted', 'rejected', 'resolved'].includes(item.status)) return undefined; item.status = status; item.resolvedAt = at; item.resolutionReason = reason; this.appeals.set(id, item); return structuredClone(item); }
  async countConfirmedReports(targetType: ModerationTargetType, targetId: string) { return [...this.reports.values()].filter(report => report.targetType === targetType && report.targetId === targetId && ['actioned', 'appealed', 'resolved'].includes(report.status)).length; }
}