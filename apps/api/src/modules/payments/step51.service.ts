import { AuthStore } from '../auth/auth.store.ts';
import { PaymentService } from './payment.service.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { AnalyticsService } from '../analytics/analytics.service.ts';
import { BillingRepository, BillingRecord, FinancialAuditEvent, PaymentIntent, PaymentIntentRequest, ReconciliationRecord, RefundRecord, RevenueAllocation } from '../../../../../packages/shared-types/src/billing.ts';
import { CreateFinancialTransactionRequest, FinancialTransaction, PaymentProvider } from '../../../../../packages/shared-types/src/payment.ts';
import { PostgresStep51Repository } from './step51.repository.ts';
import { EnvironmentPaymentProvider, Step51PaymentProvider } from './step51-provider.ts';

export interface Step51AnalyticsSink { ingest(requesterUserId: string | undefined, event: { eventName: string; category: 'commerce'; actorUserId?: string; properties?: Record<string, unknown>; source?: string }): Promise<unknown>; }

export class Step51Service {
  private readonly providers: Map<string, Step51PaymentProvider>;
  private readonly analytics: Step51AnalyticsSink;

  constructor(
    private readonly store: AuthStore = AuthStore.getInstance(),
    private readonly paymentService: PaymentService = new PaymentService(store),
    private readonly repository: BillingRepository = new PostgresStep51Repository(),
    providers: Step51PaymentProvider[] = [new EnvironmentPaymentProvider('paystack'), new EnvironmentPaymentProvider('flutterwave'), new EnvironmentPaymentProvider('stripe')],
    analytics: Step51AnalyticsSink = new AnalyticsService(),
  ) {
    this.providers = new Map(providers.map((provider) => [provider.name, provider]));
    this.analytics = analytics;
  }

  async initializePayment(userId: string, request: PaymentIntentRequest): Promise<PaymentIntent> {
    this.assertAccount(userId);
    const amount = typeof request.amountMinor === 'bigint' ? request.amountMinor : typeof request.amountMinor === 'number' && Number.isSafeInteger(request.amountMinor) ? BigInt(request.amountMinor) : typeof request.amountMinor === 'string' && /^\d+$/.test(request.amountMinor.trim()) ? BigInt(request.amountMinor.trim()) : -1n;
    if (amount <= 0n) throw new Error('amountMinor_INVALID');
    const currency = (request.currency || 'NGN').trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error('INVALID_CURRENCY');
    const provider = this.providers.get(request.provider);
    if (!provider) throw new Error('PAYMENT_PROVIDER_UNSUPPORTED');
    const transactionRequest: CreateFinancialTransactionRequest = {
      userId,
      walletId: request.walletId,
      transactionReference: `pay_${CryptoService.randomBytesHex(12)}`,
      idempotencyKey: request.idempotencyKey,
      providerName: provider.name,
      transactionType: 'payment',
      direction: 'debit',
      amountMinor: amount,
      currency,
      description: request.purpose,
      metadata: request.metadata,
      initiatedBy: userId,
    };
    const transaction = await this.paymentService.createTransaction(transactionRequest);
    const existingBilling = await this.repository.getBillingByTransaction(userId, transaction.id);
    if (existingBilling) return { transaction, providerConfigured: Boolean(provider.validateConfiguration().enabled) };
    if (transaction.providerReference) {
      return { transaction, providerConfigured: Boolean(provider.validateConfiguration().enabled) };
    }
    await this.audit(transaction.id, 'created', request.idempotencyKey, { purpose: request.purpose });

    let result;
    try { result = await provider.initialize(transactionRequest); } catch { result = { provider: provider.name, status: 'failed' as const, failureCode: 'PROVIDER_ERROR' }; }
    let updated = transaction;
    if (result.providerReference) updated = await this.paymentService.setProviderReference(userId, transaction.id, result.providerReference);
    const billing = await this.repository.createBilling({ id: CryptoService.randomUUID(), userId, financialTransactionId: updated.id, product: request.purpose, status: result.status === 'initialized' ? 'pending' : result.status === 'unavailable' ? 'pending' : 'failed', amountMinor: updated.amountMinor, currency: updated.currency, metadata: request.metadata || {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await this.repository.createRevenue({ id: CryptoService.randomUUID(), financialTransactionId: updated.id, grossAmountMinor: updated.amountMinor, feeAmountMinor: 0n, platformRevenueMinor: 0n, payableAmountMinor: updated.amountMinor, currency: updated.currency, beneficiaryId: typeof request.metadata?.beneficiaryId === 'string' ? request.metadata.beneficiaryId : undefined, createdAt: new Date().toISOString() });
    await this.audit(updated.id, 'initialized', request.idempotencyKey, { provider: provider.name, status: result.status });
    await this.track(userId, result.status === 'failed' ? 'payment_failed' : 'payment_initialized', { provider: provider.name, status: result.status, amountMinor: updated.amountMinor.toString(), currency: updated.currency });
    return { transaction: updated, paymentUrl: result.paymentUrl, providerConfigured: provider.validateConfiguration().enabled };
  }

  async verifyPayment(userId: string, transactionId: string): Promise<FinancialTransaction> {
    const transaction = await this.paymentService.getTransaction(userId, transactionId);
    if (!transaction.providerName || !transaction.providerReference) throw new Error('PROVIDER_REFERENCE_REQUIRED');
    const provider = this.providers.get(transaction.providerName);
    if (!provider) throw new Error('PAYMENT_PROVIDER_UNSUPPORTED');
    const verified = await provider.verifyPayment(transaction.providerReference);
    const updated = await this.paymentService.applyVerifiedStatus(userId, transaction.id, verified.status, verified.status === 'failed' ? 'PROVIDER_PAYMENT_FAILED' : undefined, undefined);
    await this.audit(updated.id, verified.status === 'successful' ? 'succeeded' : 'verified', undefined, { provider: provider.name, status: verified.status });
    await this.track(userId, verified.status === 'successful' ? 'payment_succeeded' : 'payment_verified', { provider: provider.name, status: verified.status });
    return updated;
  }

  async processWebhook(providerName: string, signature: string | undefined, payload: Record<string, unknown>): Promise<unknown> {
    const provider = this.providers.get(providerName);
    if (!provider) throw new Error('PAYMENT_PROVIDER_UNSUPPORTED');
    const webhook = await this.paymentService.processWebhook(provider, signature, payload);
    if (webhook.financialTransactionId) await this.audit(webhook.financialTransactionId, 'webhook_received', webhook.providerEventReference, { provider: providerName, status: webhook.status });
    return webhook;
  }

  async requestRefund(userId: string, transactionId: string, amountMinor: bigint | number | string, idempotencyKey: string, reason?: string): Promise<RefundRecord> {
    const transaction = await this.paymentService.getTransaction(userId, transactionId);
    if (transaction.status !== 'successful') throw new Error('TRANSACTION_NOT_REFUNDABLE');
    const amount = typeof amountMinor === 'bigint' ? amountMinor : BigInt(amountMinor);
    if (amount <= 0n) throw new Error('INVALID_REFUND_AMOUNT');
    const previous = await this.repository.listRefunds(transactionId);
    const refunded = previous.reduce((sum, item) => sum + item.amountMinor, 0n);
    if (refunded + amount > transaction.amountMinor) throw new Error('REFUND_EXCEEDS_CAPTURED_AMOUNT');
    const provider = transaction.providerName ? this.providers.get(transaction.providerName) : undefined;
    const result = provider?.refundPayment && transaction.providerReference ? await provider.refundPayment(transaction.providerReference, amount) : { provider: transaction.providerName || 'unavailable', status: 'unavailable' as const, failureCode: 'REFUND_PROVIDER_NOT_CONFIGURED' };
    const record: RefundRecord = { id: CryptoService.randomUUID(), financialTransactionId: transactionId, amountMinor: amount, currency: transaction.currency, status: result.status === 'succeeded' ? 'succeeded' : result.status === 'failed' ? 'failed' : 'unavailable', providerReference: result.providerReference, idempotencyKey, reason, createdAt: new Date().toISOString(), completedAt: result.status === 'succeeded' ? new Date().toISOString() : undefined };
    const saved = await this.repository.createRefund(record);
    await this.audit(transactionId, 'refunded', idempotencyKey, { amountMinor: amount.toString(), status: saved.status });
    return saved;
  }

  async getBilling(userId: string, billingId: string): Promise<BillingRecord> { const record = await this.repository.getBilling(userId, billingId); if (!record) throw new Error('BILLING_NOT_FOUND'); return record; }
  async getReconciliation(userId: string, transactionId: string): Promise<ReconciliationRecord> { const transaction = await this.paymentService.getTransaction(userId, transactionId); const record = await this.repository.getReconciliation(transaction.id); if (!record) throw new Error('RECONCILIATION_NOT_FOUND'); return record; }
  async reconcile(userId: string, transactionId: string, observedAmountMinor: bigint | number | string, providerReference?: string): Promise<ReconciliationRecord> {
    const transaction = await this.paymentService.getTransaction(userId, transactionId);
    const observed = typeof observedAmountMinor === 'bigint' ? observedAmountMinor : BigInt(observedAmountMinor);
    const matched = observed === transaction.amountMinor && (!providerReference || providerReference === transaction.providerReference);
    const record: ReconciliationRecord = { id: CryptoService.randomUUID(), financialTransactionId: transaction.id, internalReference: transaction.transactionReference, providerReference: providerReference || transaction.providerReference, status: matched ? 'matched' : 'mismatched', expectedAmountMinor: transaction.amountMinor, observedAmountMinor: observed, currency: transaction.currency, mismatchReason: matched ? undefined : 'AMOUNT_OR_PROVIDER_REFERENCE_MISMATCH', resolvedAt: matched ? new Date().toISOString() : undefined, createdAt: new Date().toISOString() };
    const saved = await this.repository.createReconciliation(record);
    await this.audit(transaction.id, matched ? 'reconciliation_matched' : 'reconciliation_mismatch', undefined, { status: saved.status });
    return saved;
  }
  async listAudit(userId: string, transactionId: string) { const transaction = await this.paymentService.getTransaction(userId, transactionId); return this.repository.listAudit(transaction.id); }

  private async audit(transactionId: string, eventType: FinancialAuditEvent['eventType'], idempotencyKey: string | undefined, metadata: Record<string, unknown>) { return this.repository.addAudit({ id: CryptoService.randomUUID(), financialTransactionId: transactionId, eventType, idempotencyKey, metadata, occurredAt: new Date().toISOString() }); }
  private async track(userId: string, eventName: string, properties: Record<string, unknown>) { try { await this.analytics.ingest(userId, { eventName, category: 'commerce', actorUserId: userId, properties, source: 'payments' }); } catch { /* analytics must not break financial state */ } }
  private assertAccount(userId: string) { if (!this.store.findAccountById(userId)) throw new Error('PAYMENT_ACCESS_DENIED'); }
}
