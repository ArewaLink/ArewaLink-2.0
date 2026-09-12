import { AuthStore } from '../auth/auth.store.ts';
import { PaymentService } from '../payments/payment.service.ts';
import { AnalyticsService } from '../analytics/analytics.service.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { RiskDecision, RiskEvaluation, RiskEvaluationRequest, RiskEvent, RiskLevel, RiskRepository, RiskReviewUpdate, RiskSignal, RiskSignalCode, RiskSignalSeverity, RiskThresholds } from '../../../../../packages/shared-types/src/fraud.ts';
import { FinancialTransaction } from '../../../../../packages/shared-types/src/payment.ts';
import { InMemoryRiskRepository } from './fraud.repository.ts';
import { BillingRepository } from '../../../../../packages/shared-types/src/billing.ts';
import { PostgresStep51Repository } from '../payments/step51.repository.ts';

export interface FraudAnalyticsSink { ingest(requesterUserId: string | undefined, event: { eventName: string; category: 'commerce'; actorUserId?: string; properties?: Record<string, unknown>; source?: string }): Promise<unknown>; }

const DEFAULT_THRESHOLDS: RiskThresholds = { mediumScore: 25, highScore: 50, criticalScore: 75, velocityWindowMs: 10 * 60_000, velocityLimit: 5, failureWindowMs: 30 * 60_000, failureLimit: 3, refundWindowMs: 24 * 60 * 60_000, refundLimit: 3, amountAnomalyMinor: 1_000_000n };

export class FraudRiskService {
  constructor(
    private readonly store: AuthStore = AuthStore.getInstance(),
    private readonly payments: PaymentService = new PaymentService(store),
    private readonly repository: RiskRepository = new InMemoryRiskRepository(),
    private readonly analytics: FraudAnalyticsSink = new AnalyticsService(),
    private readonly thresholds: RiskThresholds = DEFAULT_THRESHOLDS,
    private readonly billing: Pick<BillingRepository, 'listRefunds'> = new PostgresStep51Repository(),
  ) {}

  async evaluate(request: RiskEvaluationRequest): Promise<RiskEvaluation> {
    this.assertAccount(request.userId);
    if (!request.transactionId || !request.transactionId.trim()) throw new Error('INVALID_TRANSACTION_ID');
    const transaction = await this.payments.getTransaction(request.userId, request.transactionId);
    const now = new Date(request.now || Date.now());
    if (Number.isNaN(now.valueOf())) throw new Error('INVALID_EVALUATION_TIME');
    const idempotencyKey = request.idempotencyKey?.trim();
    if (idempotencyKey) {
      const existing = await this.repository.getEvaluationByRequest(request.userId, transaction.id, idempotencyKey);
      if (existing) return existing;
    }

    const recent = await this.payments.listTransactions(request.userId);
    const refundCount = (await this.billing.listRefunds(transaction.id)).filter((refund) => now.getTime() - new Date(refund.createdAt).getTime() <= this.thresholds.refundWindowMs).length;
    const signals = this.buildSignals(transaction, recent, refundCount, now);
    const score = Math.min(100, signals.reduce((total, signal) => total + signal.scoreContribution, 0));
    const level = this.levelFor(score);
    const decision = this.decisionFor(level);
    const evaluation: RiskEvaluation = {
      id: CryptoService.randomUUID(),
      userId: request.userId,
      transactionId: transaction.id,
      correlationId: request.correlationId || transaction.transactionReference,
      score,
      level,
      decision,
      signals,
      reason: signals.length ? signals.map((signal) => signal.reason).join('; ') : 'No configured risk signals were triggered',
      reviewStatus: decision === RiskDecision.REVIEW || decision === RiskDecision.HOLD ? 'open' : 'not_required',
      evaluatedAt: now.toISOString(),
    };
    const saved = await this.repository.saveEvaluation(evaluation, idempotencyKey);
    await this.recordEvent(saved, 'evaluated', { score: saved.score, signalCount: saved.signals.length });
    if (saved.signals.length) await this.recordEvent(saved, 'signal_triggered', { signalCount: saved.signals.length });
    if (saved.reviewStatus === 'open') await this.recordEvent(saved, 'review_required', { decision: saved.decision });
    await this.track(request.userId, 'risk_evaluation_performed', { decision: saved.decision, level: saved.level, score: saved.score, signalCount: saved.signals.length });
    return saved;
  }

  async getEvaluation(userId: string, evaluationId: string) { this.assertAccount(userId); const value = await this.repository.getEvaluation(userId, evaluationId); if (!value) throw new Error('RISK_EVALUATION_NOT_FOUND'); return value; }
  async listEvaluations(userId: string, transactionId?: string) { this.assertAccount(userId); return this.repository.listEvaluations(userId, transactionId); }
  async listEvents(userId: string, transactionId?: string) { this.assertAccount(userId); return this.repository.listEvents(userId, transactionId); }

  async updateReview(userId: string, evaluationId: string, update: RiskReviewUpdate, reviewerId: string) {
    this.assertAccount(userId);
    if (!['in_review', 'resolved', 'rejected'].includes(update.status)) throw new Error('INVALID_REVIEW_STATUS');
    if (update.status === 'resolved' && !update.outcome) throw new Error('REVIEW_OUTCOME_REQUIRED');
    const current = await this.getEvaluation(userId, evaluationId);
    if (current.reviewStatus === 'not_required' || current.reviewStatus === 'resolved' || current.reviewStatus === 'rejected') throw new Error('INVALID_REVIEW_TRANSITION');
    const updated = await this.repository.updateReview(userId, evaluationId, update, reviewerId, new Date().toISOString());
    await this.recordEvent(updated, update.status === 'resolved' || update.status === 'rejected' ? 'review_resolved' : 'decision_changed', { reviewStatus: update.status });
    await this.track(userId, 'risk_review_resolved', { reviewStatus: update.status });
    return updated;
  }

  private buildSignals(transaction: FinancialTransaction, transactions: FinancialTransaction[], refundCount: number, now: Date): RiskSignal[] {
    const signals: RiskSignal[] = [];
    const recent = transactions.filter((item) => now.getTime() - new Date(item.createdAt).getTime() <= this.thresholds.velocityWindowMs);
    if (recent.length > this.thresholds.velocityLimit) signals.push(this.signal(RiskSignalCode.TRANSACTION_VELOCITY, 'high', 30, `More than ${this.thresholds.velocityLimit} transactions were attempted in the configured velocity window`, { count: recent.length }));
    const failures = transactions.filter((item) => item.status === 'failed' && now.getTime() - new Date(item.updatedAt).getTime() <= this.thresholds.failureWindowMs);
    if (failures.length >= this.thresholds.failureLimit) signals.push(this.signal(RiskSignalCode.REPEATED_FAILURES, 'high', 25, `Repeated payment failures reached the configured threshold`, { count: failures.length }));
    const duplicateReferences = transactions.filter((item) => item.transactionReference === transaction.transactionReference).length;
    if (duplicateReferences > 1) signals.push(this.signal(RiskSignalCode.DUPLICATE_ATTEMPT, 'critical', 45, 'The transaction reference has been observed more than once', { count: duplicateReferences }));
    if (transaction.amountMinor >= this.thresholds.amountAnomalyMinor) signals.push(this.signal(RiskSignalCode.AMOUNT_ANOMALY, 'medium', 20, 'Transaction amount exceeds the configured anomaly threshold', { amountMinor: transaction.amountMinor.toString() }));
    if (refundCount >= this.thresholds.refundLimit) signals.push(this.signal(RiskSignalCode.REFUND_ACTIVITY, 'high', 25, 'Refund activity reached the configured threshold', { count: refundCount }));
    return signals;
  }

  private signal(code: RiskSignalCode, severity: RiskSignalSeverity, scoreContribution: number, reason: string, metadata: Record<string, string | number | boolean>): RiskSignal { return { code, severity, scoreContribution, reason, metadata }; }
  private levelFor(score: number): RiskLevel { if (score >= this.thresholds.criticalScore) return RiskLevel.CRITICAL; if (score >= this.thresholds.highScore) return RiskLevel.HIGH; if (score >= this.thresholds.mediumScore) return RiskLevel.MEDIUM; return RiskLevel.LOW; }
  private decisionFor(level: RiskLevel): RiskDecision { if (level === RiskLevel.CRITICAL) return RiskDecision.REJECT; if (level === RiskLevel.HIGH) return RiskDecision.HOLD; if (level === RiskLevel.MEDIUM) return RiskDecision.REVIEW; return RiskDecision.ALLOW; }
  private async recordEvent(evaluation: RiskEvaluation, eventType: RiskEvent['eventType'], metadata: Record<string, string | number | boolean>) { return this.repository.addEvent({ id: CryptoService.randomUUID(), evaluationId: evaluation.id, userId: evaluation.userId, transactionId: evaluation.transactionId, eventType, decision: evaluation.decision, metadata, occurredAt: new Date().toISOString() }); }
  private async track(userId: string, eventName: string, properties: Record<string, unknown>) { try { await this.analytics.ingest(userId, { eventName, category: 'commerce', actorUserId: userId, properties, source: 'fraud-risk' }); } catch { /* risk decisions do not depend on analytics availability */ } }
  private assertAccount(userId: string) { if (!this.store.findAccountById(userId)) throw new Error('RISK_ACCESS_DENIED'); }
}
