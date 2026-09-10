import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { PaymentService } from '../../apps/api/src/modules/payments/payment.service.ts';
import { PostgresPaymentRepository } from '../../apps/api/src/modules/payments/payment.repository.ts';
import { PaymentProvider } from '../../packages/shared-types/src/payment.ts';

export async function testPaymentsFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  const pool = getDatabasePool();
  const userId = randomUUID();
  const otherUserId = randomUUID();
  const walletId = randomUUID();
  const otherWalletId = randomUUID();
  const createdTransactionIds: string[] = [];
  const store = { findAccountById: (id: string) => id === userId || id === otherUserId ? { id } : undefined } as any;
  const repository = new PostgresPaymentRepository(pool);
  const service = new PaymentService(store, repository);

  try {
    for (const [id, suffix] of [[userId, 'primary'], [otherUserId, 'other']] as const) {
      await pool.query(
        `INSERT INTO accounts (id, phone_number, email, handle, password_hash, password_salt, status, role, is_verified, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'hash', 'salt', 'active', 'user', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [id, `+234${id.replace(/-/g, '').slice(0, 9)}`, `payment.${suffix}.${id.slice(0, 8)}@arewalink.ng`, `payment_${suffix}_${id.slice(0, 8)}`],
      );
    }
    await pool.query(`INSERT INTO wallets (id, user_id, currency, balance_minor, status) VALUES ($1, $2, 'NGN', 1000, 'active'), ($3, $4, 'NGN', 0, 'active')`, [walletId, userId, otherWalletId, otherUserId]);

    const created = await service.createTransaction({
      userId,
      walletId,
      transactionReference: `pay-${randomUUID()}`,
      idempotencyKey: `idem-${randomUUID()}`,
      providerName: 'test-provider',
      providerReference: 'provider-ref-1',
      transactionType: 'payment',
      direction: 'debit',
      amountMinor: '250',
      currency: 'NGN',
      description: 'test payment',
      metadata: { purpose: 'foundation-test' },
    });
    createdTransactionIds.push(created.id);
    if (created.amountMinor !== 250n || created.providerReference !== 'provider-ref-1' || created.status !== 'pending') throw new Error('Transaction creation or integer amount failed');

    const duplicateRequests = await Promise.all(Array.from({ length: 5 }, () => service.createTransaction({
      userId,
      walletId,
      transactionReference: created.transactionReference,
      idempotencyKey: created.idempotencyKey,
      transactionType: 'payment',
      direction: 'debit',
      amountMinor: 250,
      currency: 'NGN',
    })));
    if (new Set(duplicateRequests.map((transaction) => transaction.id)).size !== 1) throw new Error('Concurrent idempotency failed');
    const count = await pool.query('SELECT COUNT(*)::int AS count FROM financial_transactions WHERE idempotency_key = $1', [created.idempotencyKey]);
    if (count.rows[0].count !== 1) throw new Error('Idempotency uniqueness failed');

    try {
      await service.createTransaction({ ...created, userId, amountMinor: 251, transactionReference: created.transactionReference, idempotencyKey: created.idempotencyKey });
      throw new Error('Idempotency conflict should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'IDEMPOTENCY_CONFLICT') throw error;
    }

    try {
      await service.getTransaction(otherUserId, created.id);
      throw new Error('Cross-user transaction access should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'TRANSACTION_NOT_FOUND') throw error;
    }

    const processing = await service.transitionTransaction(userId, created.id, 'processing');
    if (processing.status !== 'processing') throw new Error('Legal lifecycle transition failed');
    try {
      await service.transitionTransaction(userId, created.id, 'pending');
      throw new Error('Illegal lifecycle transition should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'INVALID_TRANSACTION_TRANSITION') throw error;
    }
    try {
      await service.transitionTransaction(userId, created.id, 'successful');
      throw new Error('Client success transition should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'PAYMENT_SUCCESS_REQUIRES_VERIFICATION') throw error;
    }

    const settlement = await service.settleWalletTransaction(userId, created.id);
    if (settlement.transaction.status !== 'successful' || (settlement.wallet as any).balanceMinor !== 750n) throw new Error('Atomic wallet settlement failed');
    const retrySettlement = await service.settleWalletTransaction(userId, created.id);
    if ((retrySettlement.wallet as any).balanceMinor !== 750n) throw new Error('Settlement retry duplicated mutation');
    const ledgerCount = await pool.query('SELECT COUNT(*)::int AS count FROM wallet_ledger_entries WHERE reference_id = $1', [created.transactionReference]);
    if (ledgerCount.rows[0].count !== 1) throw new Error('Settlement created duplicate ledger entry');

    const failed = await service.createTransaction({ userId, walletId, transactionReference: `failed-${randomUUID()}`, idempotencyKey: `failed-idem-${randomUUID()}`, transactionType: 'payment', direction: 'debit', amountMinor: 999999, currency: 'NGN' });
    createdTransactionIds.push(failed.id);
    try {
      await service.settleWalletTransaction(userId, failed.id);
      throw new Error('Insufficient balance should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'INSUFFICIENT_BALANCE') throw error;
    }
    const rolledBack = await service.getTransaction(userId, failed.id);
    if (rolledBack.status !== 'pending') throw new Error('Failed settlement did not roll back transaction state');

    const webhookTransaction = await service.createTransaction({ userId, transactionReference: `webhook-${randomUUID()}`, idempotencyKey: `webhook-idem-${randomUUID()}`, transactionType: 'authorization', direction: 'debit', amountMinor: 1, currency: 'NGN' });
    createdTransactionIds.push(webhookTransaction.id);
    const provider: PaymentProvider = {
      name: 'test-provider',
      initializePayment: async () => ({}),
      verifyPayment: async (providerReference) => ({ providerReference, status: 'processing' }),
      verifyWebhook: async (signature, payload) => {
        if (signature !== 'valid-signature') throw new Error('INVALID_PROVIDER_SIGNATURE');
        return { providerEventReference: 'event-1', transactionReference: webhookTransaction.transactionReference, status: 'processing', payload };
      },
    };
    const webhook = await service.processWebhook(provider, 'valid-signature', { event: 'payment.processing' });
    const duplicateWebhook = await service.processWebhook(provider, 'valid-signature', { event: 'payment.processing' });
    if (webhook.status !== 'processed' || duplicateWebhook.id !== webhook.id) throw new Error('Webhook idempotency failed');
    const webhookCount = await pool.query('SELECT COUNT(*)::int AS count FROM payment_webhook_events WHERE provider_name = $1 AND provider_event_reference = $2', ['test-provider', 'event-1']);
    if (webhookCount.rows[0].count !== 1) throw new Error('Duplicate webhook event stored');

    return { name: 'Step 42 Payments, Funding & Financial Transaction Foundation', passed: true };
  } catch (error) {
    return { name: 'Step 42 Payments, Funding & Financial Transaction Foundation', passed: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    const paymentTable = await pool.query(`SELECT to_regclass('public.payment_webhook_events') AS table_name`);
    if (paymentTable.rows[0]?.table_name) {
      await pool.query('DELETE FROM payment_webhook_events WHERE financial_transaction_id = ANY($1::uuid[])', [createdTransactionIds]);
      await pool.query('DELETE FROM financial_transactions WHERE id = ANY($1::uuid[])', [createdTransactionIds]);
    }
    await pool.query('DELETE FROM wallet_ledger_entries WHERE wallet_id IN ($1, $2)', [walletId, otherWalletId]);
    await pool.query('DELETE FROM wallets WHERE id IN ($1, $2)', [walletId, otherWalletId]);
    await pool.query('DELETE FROM accounts WHERE id IN ($1, $2)', [userId, otherUserId]);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testPaymentsFoundation();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error ?? 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
