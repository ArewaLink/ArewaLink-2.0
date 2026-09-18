import { createHmac } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { PaymentService } from '../../apps/api/src/modules/payments/payment.service.ts';
import { Step51Service, Step51AnalyticsSink } from '../../apps/api/src/modules/payments/step51.service.ts';
import { InMemoryStep51Repository } from '../../apps/api/src/modules/payments/step51.repository.ts';
import { Step51PaymentProvider } from '../../apps/api/src/modules/payments/step51-provider.ts';
import { CreateFinancialTransactionRequest, FinancialTransaction, PaymentProvider, PaymentWebhookEvent, VerifiedPaymentWebhook } from '../../packages/shared-types/src/payment.ts';
import { PaymentProviderConfig, PaymentProviderResult } from '../../packages/shared-types/src/billing.ts';

class InMemoryPaymentRepository {
  private transactions = new Map<string, FinancialTransaction>();
  private keys = new Map<string, string>();
  private webhooks = new Map<string, PaymentWebhookEvent>();
  async createTransaction(request: CreateFinancialTransactionRequest): Promise<FinancialTransaction> {
    const existingId = this.keys.get(request.idempotencyKey);
    if (existingId) {
      const existing = this.transactions.get(existingId)!;
      if (existing.amountMinor !== BigInt(request.amountMinor) || existing.userId !== request.userId) throw new Error('IDEMPOTENCY_CONFLICT');
      return structuredClone(existing);
    }
    const amount = BigInt(request.amountMinor);
    if (amount <= 0n) throw new Error('amountMinor_INVALID');
    const now = new Date().toISOString();
    const transaction: FinancialTransaction = { id: `tx_${this.transactions.size + 1}`, userId: request.userId, walletId: request.walletId, transactionReference: request.transactionReference, idempotencyKey: request.idempotencyKey, providerName: request.providerName, providerReference: request.providerReference, transactionType: request.transactionType, direction: request.direction, status: 'pending', amountMinor: amount, currency: (request.currency || 'NGN').toUpperCase(), description: request.description, metadata: request.metadata || {}, initiatedBy: request.initiatedBy, createdAt: now, updatedAt: now };
    this.transactions.set(transaction.id, transaction); this.keys.set(transaction.idempotencyKey, transaction.id); return structuredClone(transaction);
  }
  async getTransaction(userId: string, id: string) { const tx = this.transactions.get(id); return tx?.userId === userId ? structuredClone(tx) : undefined; }
  async getTransactionByReference(reference: string) { const tx = [...this.transactions.values()].find((item) => item.transactionReference === reference); return tx ? structuredClone(tx) : undefined; }
  async listTransactions(userId: string) { return [...this.transactions.values()].filter((tx) => tx.userId === userId).map((transaction) => structuredClone(transaction)); }
  async transitionTransaction(userId: string, id: string, status: any, failureCode?: string, failureReason?: string) { const tx = await this.getTransaction(userId, id); if (!tx) throw new Error('TRANSACTION_NOT_FOUND'); tx.status = status; tx.failureCode = failureCode; tx.failureReason = failureReason; tx.updatedAt = new Date().toISOString(); this.transactions.set(id, tx); return structuredClone(tx); }
  async settleWalletTransaction() { throw new Error('WALLET_NOT_CONFIGURED'); }
  async processWebhook(providerName: string, event: any, status: any) { const key = `${providerName}:${event.providerEventReference}`; const existing = this.webhooks.get(key); if (existing) return structuredClone(existing); const now = new Date().toISOString(); const webhook: PaymentWebhookEvent = { id: `webhook_${this.webhooks.size + 1}`, providerName, providerEventReference: event.providerEventReference, providerTransactionReference: event.providerTransactionReference, financialTransactionId: event.financialTransactionId, status: 'processed', payload: event.payload, processingAttempts: 1, receivedAt: now, processedAt: now, updatedAt: now }; this.webhooks.set(key, webhook); return structuredClone(webhook); }
  async setProviderReference(userId: string, id: string, providerReference: string) { const tx = await this.getTransaction(userId, id); if (!tx) throw new Error('TRANSACTION_NOT_FOUND'); tx.providerReference = providerReference; tx.status = 'processing'; this.transactions.set(id, tx); return structuredClone(tx); }
}

class TestProvider implements Step51PaymentProvider {
  readonly name = 'test-provider';
  readonly secret = 'step51-test-secret';
  initializeCalls = 0;
  validateConfiguration(): PaymentProviderConfig { return { name: this.name, enabled: true }; }
  async initialize(): Promise<PaymentProviderResult> { this.initializeCalls += 1; return { provider: this.name, status: 'initialized', providerReference: 'provider-ref-1', paymentUrl: 'https://provider.invalid/checkout' }; }
  async initializePayment(): Promise<{ providerReference?: string }> { return { providerReference: 'provider-ref-1' }; }
  async verifyPayment(providerReference: string) { return { status: 'successful' as const, providerReference }; }
  async refundPayment() { return { provider: this.name, status: 'succeeded' as const, providerReference: 'refund-ref-1' }; }
  async verifyWebhook(signature: string | undefined, payload: Record<string, unknown>): Promise<VerifiedPaymentWebhook> {
    const expected = createHmac('sha256', this.secret).update(JSON.stringify(payload)).digest('hex');
    if (signature !== expected) throw new Error('INVALID_PROVIDER_SIGNATURE');
    return { providerEventReference: String(payload.providerEventReference), providerTransactionReference: String(payload.providerTransactionReference), transactionReference: String(payload.transactionReference), status: payload.status as VerifiedPaymentWebhook['status'], payload };
  }
}

class CapturingAnalytics implements Step51AnalyticsSink {
  events: string[] = [];
  async ingest(_userId: string | undefined, event: any) { this.events.push(event.eventName); }
}

export async function testStep51PaymentsBillingReconciliation(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 51: Payments, Billing & Revenue Reconciliation';
  try {
    const store = AuthStore.getInstance(); store.resetForTesting();
    const userId = 'a1111111-1111-4111-8111-111111111111';
    const otherUserId = 'a2222222-2222-4222-8222-222222222222';
    const paymentRepository = new InMemoryPaymentRepository();
    const paymentService = new PaymentService(store, paymentRepository as any);
    const billingRepository = new InMemoryStep51Repository();
    const provider = new TestProvider();
    const analytics = new CapturingAnalytics();
    const service = new Step51Service(store, paymentService, billingRepository, [provider], analytics);

    const initialized = await service.initializePayment(userId, { amountMinor: '100050', currency: 'NGN', purpose: 'premium_subscription', provider: provider.name, idempotencyKey: 'step51-idem-1', metadata: { planCode: 'premium_monthly' } });
    if (initialized.transaction.amountMinor !== 100050n || initialized.transaction.status !== 'processing' || !initialized.paymentUrl) throw new Error('Money precision or initialization failed');
    const duplicate = await service.initializePayment(userId, { amountMinor: 100050, currency: 'NGN', purpose: 'premium_subscription', provider: provider.name, idempotencyKey: 'step51-idem-1' });
    if (duplicate.transaction.id !== initialized.transaction.id || provider.initializeCalls !== 1) throw new Error('Payment idempotency/provider boundary failed');

    let invalidCurrencyRejected = false;
    try { await service.initializePayment(otherUserId, { amountMinor: 10, currency: 'BADX', purpose: 'coins_purchase', provider: provider.name, idempotencyKey: 'invalid-currency' }); } catch (error: any) { invalidCurrencyRejected = ['INVALID_CURRENCY', 'amountMinor_INVALID'].includes(error.message); }
    if (!invalidCurrencyRejected) throw new Error('Invalid currency accepted');
    const verified = await service.verifyPayment(userId, initialized.transaction.id);
    if (verified.status !== 'successful') throw new Error('Provider verification did not transition payment safely');
    try { await service.verifyPayment(otherUserId, initialized.transaction.id); throw new Error('Cross-user payment access succeeded'); } catch (error: any) { if (error.message !== 'TRANSACTION_NOT_FOUND') throw error; }

    const refund = await service.requestRefund(userId, initialized.transaction.id, 50000, 'refund-1', 'Customer request');
    if (refund.status !== 'succeeded' || refund.amountMinor !== 50000n) throw new Error('Refund boundary failed');
    try { await service.requestRefund(userId, initialized.transaction.id, 60000, 'refund-2'); throw new Error('Refund exceeded captured amount'); } catch (error: any) { if (error.message !== 'REFUND_EXCEEDS_CAPTURED_AMOUNT') throw error; }
    const refundRepeat = await service.requestRefund(userId, initialized.transaction.id, 50000, 'refund-1');
    if (refundRepeat.id !== refund.id) throw new Error('Refund idempotency failed');

    const reconciliation = await service.reconcile(userId, initialized.transaction.id, 100050, 'provider-ref-1');
    if (reconciliation.status !== 'matched') throw new Error('Matched reconciliation failed');
    const mismatch = await service.reconcile(userId, initialized.transaction.id, 99999, 'wrong-ref');
    if (mismatch.status !== 'mismatched') throw new Error('Mismatched reconciliation failed');
    const audit = await service.listAudit(userId, initialized.transaction.id);
    if (audit.length < 4 || audit.some((event) => JSON.stringify(event).match(/secret|card|cvv|token/i))) throw new Error('Financial audit trail or secret filtering failed');
    if (!analytics.events.includes('payment_initialized') || !analytics.events.includes('payment_succeeded')) throw new Error('Analytics lifecycle integration failed');

    const webhookPayload = { providerEventReference: 'event-1', providerTransactionReference: 'provider-ref-1', transactionReference: initialized.transaction.transactionReference, status: 'successful' };
    const signature = createHmac('sha256', provider.secret).update(JSON.stringify(webhookPayload)).digest('hex');
    try { await service.processWebhook(provider.name, 'invalid', webhookPayload); throw new Error('Invalid webhook signature accepted'); } catch (error: any) { if (error.message !== 'INVALID_PROVIDER_SIGNATURE') throw error; }
    await service.processWebhook(provider.name, signature, webhookPayload);
    await service.processWebhook(provider.name, signature, webhookPayload);

    const unavailable = new Step51Service(store, paymentService, new InMemoryStep51Repository(), [new (class implements Step51PaymentProvider { readonly name = 'paystack'; validateConfiguration() { return { name: this.name, enabled: false }; } async initialize() { return { provider: this.name, status: 'unavailable' as const, failureCode: 'PROVIDER_NOT_CONFIGURED' }; } async initializePayment() { return {}; } async verifyPayment(providerReference: string) { return { status: 'successful' as const, providerReference }; } async refundPayment() { return { provider: this.name, status: 'succeeded' as const, providerReference: 'refund-ref-1' }; } async verifyWebhook(_signature: string | undefined, _payload: Record<string, unknown>): Promise<VerifiedPaymentWebhook> { throw new Error('PROVIDER_NOT_CONFIGURED'); } })()], analytics);
    const unavailablePayment = await unavailable.initializePayment(userId, { amountMinor: 1, purpose: 'coins_purchase', provider: 'paystack', idempotencyKey: 'unavailable-1' });
    if (unavailablePayment.providerConfigured || unavailablePayment.transaction.status !== 'pending') throw new Error('Provider unavailable state was not explicit');

    let unsupportedProviderRejected = false;
    try {
      await unavailable.initializePayment(userId, { amountMinor: 1, purpose: 'coins_purchase', provider: 'unknown-provider', idempotencyKey: 'unknown-provider-1' });
    } catch (error: any) {
      unsupportedProviderRejected = error.message === 'PAYMENT_PROVIDER_UNSUPPORTED';
    }
    if (!unsupportedProviderRejected) throw new Error('Unknown payment provider was not rejected');

    return { name, passed: true };
  } catch (error: any) { return { name, passed: false, error: error?.message || String(error) }; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep51PaymentsBillingReconciliation();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
