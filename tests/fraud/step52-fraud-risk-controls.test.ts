import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { pathToFileURL } from 'node:url';
import { PaymentService } from '../../apps/api/src/modules/payments/payment.service.ts';
import { FraudAnalyticsSink, FraudRiskService } from '../../apps/api/src/modules/fraud/fraud.service.ts';
import { InMemoryRiskRepository } from '../../apps/api/src/modules/fraud/fraud.repository.ts';
import { RiskDecision, RiskThresholds } from '../../packages/shared-types/src/fraud.ts';
import { FinancialTransaction } from '../../packages/shared-types/src/payment.ts';

class PaymentRepositoryDouble {
  transactions: FinancialTransaction[] = [];
  async createTransaction(request: any) {
    const existing = this.transactions.find((transaction) => transaction.idempotencyKey === request.idempotencyKey);
    if (existing) return structuredClone(existing);
    const transaction: FinancialTransaction = { id: `tx_${this.transactions.length + 1}`, userId: request.userId, transactionReference: request.transactionReference, idempotencyKey: request.idempotencyKey, providerName: request.providerName, transactionType: request.transactionType, direction: request.direction, status: request.status || 'pending', amountMinor: BigInt(request.amountMinor), currency: request.currency || 'NGN', metadata: request.metadata || {}, createdAt: request.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
    this.transactions.push(transaction);
    return structuredClone(transaction);
  }
  async getTransaction(userId: string, id: string) { const transaction = this.transactions.find((item) => item.id === id && item.userId === userId); return transaction ? structuredClone(transaction) : undefined; }
  async getTransactionByReference(reference: string) { const transaction = this.transactions.find((item) => item.transactionReference === reference); return transaction ? structuredClone(transaction) : undefined; }
  async listTransactions(userId: string) { return this.transactions.filter((item) => item.userId === userId).map((item) => structuredClone(item)); }
  async transitionTransaction() { throw new Error('UNUSED'); }
  async settleWalletTransaction() { throw new Error('UNUSED'); }
  async processWebhook() { throw new Error('UNUSED'); }
  async setProviderReference() { throw new Error('UNUSED'); }
}

class AnalyticsDouble implements FraudAnalyticsSink {
  events: string[] = [];
  async ingest(_userId: string | undefined, event: any) { this.events.push(event.eventName); }
}

const billingDouble = { refundCount: 0, listRefunds: async function () { return Array.from({ length: this.refundCount }, (_, index) => ({ id: `refund_${index}`, createdAt: '2026-09-12T09:00:00.000Z' } as any)); } };
const thresholds: RiskThresholds = { mediumScore: 20, highScore: 40, criticalScore: 70, velocityWindowMs: 60 * 60_000, velocityLimit: 2, failureWindowMs: 60 * 60_000, failureLimit: 2, refundWindowMs: 24 * 60 * 60_000, refundLimit: 2, amountAnomalyMinor: 500n };

export async function testStep52FraudRiskControls(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 52: Fraud Detection & Transaction Risk Controls';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const userId = 'a1111111-1111-4111-8111-111111111111';
    const otherUserId = 'a2222222-2222-4222-8222-222222222222';
    const paymentRepository = new PaymentRepositoryDouble();
    const paymentService = new PaymentService(store, paymentRepository as any);
    const riskRepository = new InMemoryRiskRepository();
    const analytics = new AnalyticsDouble();
    const service = new FraudRiskService(store, paymentService, riskRepository, analytics, thresholds, billingDouble);

    const low = await paymentService.createTransaction({ userId, transactionReference: 'risk-low', idempotencyKey: 'risk-low', transactionType: 'payment', direction: 'debit', amountMinor: 100, currency: 'NGN' });
    const lowEvaluation = await service.evaluate({ userId, transactionId: low.id, idempotencyKey: 'eval-low', now: '2026-09-12T10:00:00.000Z' });
    const lowRepeat = await service.evaluate({ userId, transactionId: low.id, idempotencyKey: 'eval-low', now: '2026-09-12T10:01:00.000Z' });
    if (lowEvaluation.decision !== RiskDecision.ALLOW || lowRepeat.id !== lowEvaluation.id || lowEvaluation.score !== 0) throw new Error('Low-risk determinism or idempotency failed');

    const medium = await paymentService.createTransaction({ userId, transactionReference: 'risk-medium', idempotencyKey: 'risk-medium', transactionType: 'payment', direction: 'debit', amountMinor: 600, currency: 'NGN' });
    const mediumEvaluation = await service.evaluate({ userId, transactionId: medium.id, idempotencyKey: 'eval-medium', now: '2026-09-12T10:00:00.000Z' });
    if (mediumEvaluation.decision !== RiskDecision.REVIEW || !mediumEvaluation.signals.some((signal) => signal.code === 'amount_anomaly')) throw new Error('Medium amount anomaly risk failed');

    const failedA = await paymentService.createTransaction({ userId, transactionReference: 'risk-failed-a', idempotencyKey: 'risk-failed-a', transactionType: 'payment', direction: 'debit', amountMinor: 100, currency: 'NGN' });
    failedA.status = 'failed'; failedA.updatedAt = '2026-09-12T09:30:00.000Z'; paymentRepository.transactions[paymentRepository.transactions.findIndex((item) => item.id === failedA.id)] = failedA;
    const failedB = await paymentService.createTransaction({ userId, transactionReference: 'risk-failed-b', idempotencyKey: 'risk-failed-b', transactionType: 'payment', direction: 'debit', amountMinor: 100, currency: 'NGN' });
    failedB.status = 'failed'; failedB.updatedAt = '2026-09-12T09:31:00.000Z'; paymentRepository.transactions[paymentRepository.transactions.findIndex((item) => item.id === failedB.id)] = failedB;
    const high = await paymentService.createTransaction({ userId, transactionReference: 'risk-high', idempotencyKey: 'risk-high', transactionType: 'payment', direction: 'debit', amountMinor: 100, currency: 'NGN' });
    const highEvaluation = await service.evaluate({ userId, transactionId: high.id, idempotencyKey: 'eval-high', now: '2026-09-12T10:00:00.000Z' });
    if (highEvaluation.decision !== RiskDecision.HOLD || !highEvaluation.signals.some((signal) => signal.code === 'repeated_failures')) throw new Error('High repeated-failure risk failed');

    const criticalA = await paymentService.createTransaction({ userId, transactionReference: 'risk-critical', idempotencyKey: 'risk-critical-a', transactionType: 'payment', direction: 'debit', amountMinor: 700, currency: 'NGN' });
    const criticalB = await paymentService.createTransaction({ userId, transactionReference: 'risk-critical', idempotencyKey: 'risk-critical-b', transactionType: 'payment', direction: 'debit', amountMinor: 700, currency: 'NGN' });
    const criticalEvaluation = await service.evaluate({ userId, transactionId: criticalB.id, idempotencyKey: 'eval-critical', now: '2026-09-12T10:00:00.000Z' });
    if (criticalEvaluation.decision !== RiskDecision.REJECT || !criticalEvaluation.signals.some((signal) => signal.code === 'duplicate_attempt')) throw new Error('Critical duplicate/replay risk failed');

    billingDouble.refundCount = 2;
    const refundRisk = await service.evaluate({ userId, transactionId: low.id, idempotencyKey: 'eval-refund', now: '2026-09-12T10:00:00.000Z' });
    if (!refundRisk.signals.some((signal) => signal.code === 'refund_activity')) throw new Error('Refund-pattern risk signal failed');

    const beforeStatus = paymentRepository.transactions.find((item) => item.id === criticalB.id)!.status;
    const events = await service.listEvents(userId, criticalB.id);
    if (events.length < 2 || paymentRepository.transactions.find((item) => item.id === criticalB.id)!.status !== beforeStatus) throw new Error('Risk evaluation created financial side effects or no audit events');

    const review = await service.updateReview(userId, mediumEvaluation.id, { status: 'in_review' }, userId);
    const resolved = await service.updateReview(userId, review.id, { status: 'resolved', outcome: 'approved', reason: 'Verified customer context' }, userId);
    if (resolved.reviewStatus !== 'resolved' || resolved.reviewOutcome !== 'approved') throw new Error('Review lifecycle failed');
    try { await service.evaluate({ userId: otherUserId, transactionId: low.id }); throw new Error('Unauthorized evaluation succeeded'); } catch (error: any) { if (error.message !== 'RISK_ACCESS_DENIED') throw error; }
    if (!analytics.events.includes('risk_evaluation_performed') || analytics.events.length < 4) throw new Error('Analytics integration failed');
    if (JSON.stringify(criticalEvaluation).match(/password|secret|card|cvv|token/i)) throw new Error('Sensitive data exposed in risk evaluation');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep52FraudRiskControls();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
