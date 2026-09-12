import { Pool } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import {
  CreateFinancialTransactionRequest,
  FinancialTransaction,
  FinancialTransactionStatus,
  PaymentWebhookEvent,
} from '../../../../../packages/shared-types/src/payment.ts';
import { Wallet } from '../../../../../packages/shared-types/src/wallet.ts';

export interface PaymentRepository {
  createTransaction(request: CreateFinancialTransactionRequest): Promise<FinancialTransaction>;
  getTransaction(userId: string, transactionId: string): Promise<FinancialTransaction | undefined>;
  getTransactionByReference(transactionReference: string): Promise<FinancialTransaction | undefined>;
  listTransactions(userId: string): Promise<FinancialTransaction[]>;
  transitionTransaction(userId: string, transactionId: string, status: FinancialTransactionStatus, failureCode?: string, failureReason?: string): Promise<FinancialTransaction>;
  settleWalletTransaction(userId: string, transactionId: string): Promise<{ transaction: FinancialTransaction; wallet: Wallet }>;
  processWebhook(providerName: string, event: Omit<PaymentWebhookEvent, 'id' | 'providerName' | 'status' | 'processingAttempts' | 'receivedAt' | 'updatedAt'>, status: FinancialTransactionStatus, failureCode?: string, failureReason?: string): Promise<PaymentWebhookEvent>;
  setProviderReference(userId: string, transactionId: string, providerReference: string): Promise<FinancialTransaction>;
}

function toBigInt(value: bigint | number | string, field: string): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isInteger(value) && Number.isSafeInteger(value)) return BigInt(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return BigInt(value.trim());
  throw new Error(`${field}_INVALID`);
}

function fromDbBigInt(value: string | number | bigint): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return BigInt(value);
  if (/^\d+$/.test(value)) return BigInt(value);
  throw new Error('INVALID_AMOUNT');
}

function normalizeCurrency(currency?: string): string {
  const value = (currency ?? 'NGN').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(value)) throw new Error('INVALID_CURRENCY');
  return value;
}

function parseTransaction(row: any): FinancialTransaction {
  return {
    id: row.id,
    userId: row.user_id,
    walletId: row.wallet_id ?? undefined,
    transactionReference: row.transaction_reference,
    idempotencyKey: row.idempotency_key,
    providerName: row.provider_name ?? undefined,
    providerReference: row.provider_reference ?? undefined,
    transactionType: row.transaction_type,
    direction: row.direction,
    status: row.status,
    amountMinor: fromDbBigInt(row.amount_minor),
    currency: row.currency,
    description: row.description ?? undefined,
    metadata: row.metadata ?? {},
    failureCode: row.failure_code ?? undefined,
    failureReason: row.failure_reason ?? undefined,
    initiatedBy: row.initiated_by ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at ?? undefined,
  };
}

function parseWallet(row: any): Wallet {
  return {
    id: row.id,
    userId: row.user_id,
    currency: row.currency,
    balanceMinor: fromDbBigInt(row.balance_minor),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseWebhook(row: any): PaymentWebhookEvent {
  return {
    id: row.id,
    providerName: row.provider_name,
    providerEventReference: row.provider_event_reference,
    providerTransactionReference: row.provider_transaction_reference ?? undefined,
    financialTransactionId: row.financial_transaction_id ?? undefined,
    status: row.status,
    payload: row.payload ?? {},
    processingAttempts: row.processing_attempts,
    lastError: row.last_error ?? undefined,
    receivedAt: row.received_at,
    processedAt: row.processed_at ?? undefined,
    updatedAt: row.updated_at,
  };
}

export class PostgresPaymentRepository implements PaymentRepository {
  constructor(private pool: Pool = getDatabasePool()) {}

  async createTransaction(request: CreateFinancialTransactionRequest): Promise<FinancialTransaction> {
    const amount = toBigInt(request.amountMinor, 'amountMinor');
    if (amount <= 0n) throw new Error('amountMinor_INVALID');
    const reference = request.transactionReference.trim();
    const idempotencyKey = request.idempotencyKey.trim();
    if (!reference) throw new Error('INVALID_REFERENCE');
    if (!idempotencyKey) throw new Error('INVALID_IDEMPOTENCY_KEY');

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO financial_transactions (
          user_id, wallet_id, transaction_reference, idempotency_key, provider_name, provider_reference,
          transaction_type, direction, amount_minor, currency, description, metadata, initiated_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        ON CONFLICT (idempotency_key) DO NOTHING RETURNING *`,
        [request.userId, request.walletId ?? null, reference, idempotencyKey, request.providerName ?? null, request.providerReference ?? null,
          request.transactionType, request.direction, amount.toString(), normalizeCurrency(request.currency), request.description ?? null,
          JSON.stringify(request.metadata ?? {}), request.initiatedBy ?? request.userId],
      );
      const row = inserted.rows[0] ?? (await client.query('SELECT * FROM financial_transactions WHERE idempotency_key = $1 FOR UPDATE', [idempotencyKey])).rows[0];
      if (!row) throw new Error('TRANSACTION_CREATE_FAILED');
      if (row.user_id !== request.userId || row.transaction_reference !== reference || row.amount_minor.toString() !== amount.toString() || row.currency !== normalizeCurrency(request.currency)) {
        throw new Error('IDEMPOTENCY_CONFLICT');
      }
      await client.query('COMMIT');
      return parseTransaction(row);
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as any)?.code === '23505') throw new Error('TRANSACTION_REFERENCE_EXISTS');
      throw error;
    } finally {
      client.release();
    }
  }

  async getTransaction(userId: string, transactionId: string): Promise<FinancialTransaction | undefined> {
    const result = await this.pool.query('SELECT * FROM financial_transactions WHERE id = $1 AND user_id = $2', [transactionId, userId]);
    return result.rows[0] ? parseTransaction(result.rows[0]) : undefined;
  }

  async getTransactionByReference(transactionReference: string): Promise<FinancialTransaction | undefined> {
    const result = await this.pool.query('SELECT * FROM financial_transactions WHERE transaction_reference = $1', [transactionReference]);
    return result.rows[0] ? parseTransaction(result.rows[0]) : undefined;
  }

  async setProviderReference(userId: string, transactionId: string, providerReference: string): Promise<FinancialTransaction> {
    const value = providerReference.trim();
    if (!value) throw new Error('INVALID_PROVIDER_REFERENCE');
    const result = await this.pool.query(
      `UPDATE financial_transactions SET provider_reference = $1, status = CASE WHEN status = 'pending' THEN 'processing'::financial_transaction_status ELSE status END, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND user_id = $3 RETURNING *`,
      [value, transactionId, userId],
    );
    if (!result.rows[0]) throw new Error('TRANSACTION_NOT_FOUND');
    return parseTransaction(result.rows[0]);
  }

  async listTransactions(userId: string): Promise<FinancialTransaction[]> {
    const result = await this.pool.query('SELECT * FROM financial_transactions WHERE user_id = $1 ORDER BY created_at DESC, id DESC', [userId]);
    return result.rows.map(parseTransaction);
  }

  async transitionTransaction(userId: string, transactionId: string, status: FinancialTransactionStatus, failureCode?: string, failureReason?: string): Promise<FinancialTransaction> {
    const result = await this.pool.query(
      `UPDATE financial_transactions
         SET status = $1::financial_transaction_status, failure_code = $2, failure_reason = $3,
           completed_at = CASE WHEN $6::financial_transaction_status IN ('successful', 'failed', 'cancelled', 'reversed') THEN COALESCE(completed_at, CURRENT_TIMESTAMP) ELSE completed_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4 AND user_id = $5 RETURNING *`,
      [status, failureCode ?? null, failureReason ?? null, transactionId, userId, status],
    );
    if (!result.rows[0]) throw new Error('TRANSACTION_NOT_FOUND');
    return parseTransaction(result.rows[0]);
  }

  async settleWalletTransaction(userId: string, transactionId: string): Promise<{ transaction: FinancialTransaction; wallet: Wallet }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const transactionResult = await client.query('SELECT * FROM financial_transactions WHERE id = $1 AND user_id = $2 FOR UPDATE', [transactionId, userId]);
      const transactionRow = transactionResult.rows[0];
      if (!transactionRow) throw new Error('TRANSACTION_NOT_FOUND');
      if (transactionRow.status === 'successful') {
        const walletResult = await client.query('SELECT * FROM wallets WHERE id = $1 AND user_id = $2', [transactionRow.wallet_id, userId]);
        if (!walletResult.rows[0]) throw new Error('WALLET_NOT_FOUND');
        await client.query('COMMIT');
        return { transaction: parseTransaction(transactionRow), wallet: parseWallet(walletResult.rows[0]) };
      }
      if (!['pending', 'processing'].includes(transactionRow.status)) throw new Error('TRANSACTION_NOT_SETTLEABLE');

      let walletResult = await client.query('SELECT * FROM wallets WHERE id = $1 AND user_id = $2 FOR UPDATE', [transactionRow.wallet_id, userId]);
      if (!walletResult.rows[0]) throw new Error('WALLET_NOT_FOUND');
      const walletRow = walletResult.rows[0];
      if (walletRow.status !== 'active') throw new Error('WALLET_SUSPENDED');
      const existingLedger = await client.query('SELECT * FROM wallet_ledger_entries WHERE wallet_id = $1 AND reference_id = $2 FOR UPDATE', [walletRow.id, transactionRow.transaction_reference]);
      let nextBalance = fromDbBigInt(walletRow.balance_minor);
      if (!existingLedger.rows[0]) {
        const amount = fromDbBigInt(transactionRow.amount_minor);
        if (transactionRow.direction === 'debit' && nextBalance < amount) throw new Error('INSUFFICIENT_BALANCE');
        nextBalance = transactionRow.direction === 'credit' ? nextBalance + amount : nextBalance - amount;
        await client.query('UPDATE wallets SET balance_minor = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [nextBalance.toString(), walletRow.id]);
        await client.query(
          `INSERT INTO wallet_ledger_entries (wallet_id, reference_id, entry_type, direction, amount_minor, balance_after_minor, currency, description, metadata)
           VALUES ($1, $2, 'adjustment', $3, $4, $5, $6, $7, $8)`,
          [walletRow.id, transactionRow.transaction_reference, transactionRow.direction, transactionRow.amount_minor.toString(), nextBalance.toString(), transactionRow.currency, transactionRow.description, JSON.stringify(transactionRow.metadata ?? {})],
        );
      }
      const updatedTransaction = await client.query(
        `UPDATE financial_transactions SET wallet_id = $1, status = 'successful', completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *`,
        [walletRow.id, transactionId],
      );
      walletResult = await client.query('SELECT * FROM wallets WHERE id = $1 FOR UPDATE', [walletRow.id]);
      await client.query('COMMIT');
      return { transaction: parseTransaction(updatedTransaction.rows[0]), wallet: parseWallet(walletResult.rows[0]) };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async processWebhook(providerName: string, event: Omit<PaymentWebhookEvent, 'id' | 'providerName' | 'status' | 'processingAttempts' | 'receivedAt' | 'updatedAt'>, status: FinancialTransactionStatus, failureCode?: string, failureReason?: string): Promise<PaymentWebhookEvent> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO payment_webhook_events (provider_name, provider_event_reference, provider_transaction_reference, financial_transaction_id, payload, status, processing_attempts)
         VALUES ($1, $2, $3, $4, $5, 'processing', 1)
         ON CONFLICT (provider_name, provider_event_reference) DO UPDATE SET processing_attempts = payment_webhook_events.processing_attempts + 1, updated_at = CURRENT_TIMESTAMP
         RETURNING *`,
        [providerName, event.providerEventReference, event.providerTransactionReference ?? null, event.financialTransactionId ?? null, JSON.stringify(event.payload)],
      );
      const webhookRow = inserted.rows[0];
      if (webhookRow.status === 'processed') {
        await client.query('COMMIT');
        return parseWebhook(webhookRow);
      }
      const transaction = await client.query('SELECT * FROM financial_transactions WHERE id = $1 FOR UPDATE', [event.financialTransactionId]);
      if (!transaction.rows[0]) throw new Error('TRANSACTION_NOT_FOUND');
      if (status === 'successful' && transaction.rows[0].wallet_id) {
        const walletResult = await client.query('SELECT * FROM wallets WHERE id = $1 AND user_id = $2 FOR UPDATE', [transaction.rows[0].wallet_id, transaction.rows[0].user_id]);
        if (!walletResult.rows[0]) throw new Error('WALLET_NOT_FOUND');
        if (walletResult.rows[0].status !== 'active') throw new Error('WALLET_SUSPENDED');
        const existingLedger = await client.query('SELECT 1 FROM wallet_ledger_entries WHERE wallet_id = $1 AND reference_id = $2 FOR UPDATE', [walletResult.rows[0].id, transaction.rows[0].transaction_reference]);
        if (!existingLedger.rows[0]) {
          const currentBalance = fromDbBigInt(walletResult.rows[0].balance_minor);
          const amount = fromDbBigInt(transaction.rows[0].amount_minor);
          if (transaction.rows[0].direction === 'debit' && currentBalance < amount) throw new Error('INSUFFICIENT_BALANCE');
          const nextBalance = transaction.rows[0].direction === 'credit' ? currentBalance + amount : currentBalance - amount;
          await client.query('UPDATE wallets SET balance_minor = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [nextBalance.toString(), walletResult.rows[0].id]);
          await client.query(
            `INSERT INTO wallet_ledger_entries (wallet_id, reference_id, entry_type, direction, amount_minor, balance_after_minor, currency, description, metadata)
             VALUES ($1, $2, 'adjustment', $3, $4, $5, $6, $7, $8)`,
            [walletResult.rows[0].id, transaction.rows[0].transaction_reference, transaction.rows[0].direction, amount.toString(), nextBalance.toString(), transaction.rows[0].currency, transaction.rows[0].description, JSON.stringify(transaction.rows[0].metadata ?? {})],
          );
        }
      }
      await client.query(
        `UPDATE financial_transactions SET status = $1::financial_transaction_status, failure_code = $2, failure_reason = $3,
         completed_at = CASE WHEN $5::financial_transaction_status IN ('successful', 'failed', 'cancelled', 'reversed') THEN CURRENT_TIMESTAMP ELSE completed_at END,
         updated_at = CURRENT_TIMESTAMP WHERE id = $4`,
        [status, failureCode ?? null, failureReason ?? null, event.financialTransactionId, status],
      );
      const processed = await client.query(`UPDATE payment_webhook_events SET status = 'processed', processed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`, [webhookRow.id]);
      await client.query('COMMIT');
      return parseWebhook(processed.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
