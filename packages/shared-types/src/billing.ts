import { FinancialTransaction, FinancialTransactionStatus } from './payment.ts';

export type BillingProduct = 'premium_subscription' | 'coins_purchase' | 'marketplace_purchase' | 'advertising_spend' | 'creator_capability' | 'transactional_account';
export type BillingStatus = 'pending' | 'active' | 'paid' | 'failed' | 'cancelled' | 'expired' | 'refunded';
export type RefundStatus = 'pending' | 'processing' | 'succeeded' | 'failed' | 'unavailable';
export type ReconciliationStatus = 'unreconciled' | 'matched' | 'mismatched' | 'resolved';

export interface PaymentIntentRequest {
  amountMinor: bigint | number | string;
  currency?: string;
  purpose: BillingProduct;
  provider: string;
  idempotencyKey: string;
  walletId?: string;
  metadata?: Record<string, unknown>;
}

export interface PaymentIntent {
  transaction: FinancialTransaction;
  paymentUrl?: string;
  providerConfigured: boolean;
}

export interface BillingRecord {
  id: string;
  userId: string;
  financialTransactionId: string;
  product: BillingProduct;
  status: BillingStatus;
  amountMinor: bigint;
  currency: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface RevenueAllocation {
  id: string;
  financialTransactionId: string;
  grossAmountMinor: bigint;
  feeAmountMinor: bigint;
  platformRevenueMinor: bigint;
  payableAmountMinor: bigint;
  currency: string;
  beneficiaryId?: string;
  createdAt: string;
}

export interface RefundRecord {
  id: string;
  financialTransactionId: string;
  amountMinor: bigint;
  currency: string;
  status: RefundStatus;
  providerReference?: string;
  idempotencyKey: string;
  reason?: string;
  createdAt: string;
  completedAt?: string;
}

export interface ReconciliationRecord {
  id: string;
  financialTransactionId: string;
  internalReference: string;
  providerReference?: string;
  status: ReconciliationStatus;
  expectedAmountMinor: bigint;
  observedAmountMinor?: bigint;
  currency: string;
  mismatchReason?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface FinancialAuditEvent {
  id: string;
  financialTransactionId: string;
  eventType: 'created' | 'initialized' | 'verified' | 'succeeded' | 'failed' | 'refunded' | 'webhook_received' | 'reconciliation_matched' | 'reconciliation_mismatch';
  idempotencyKey?: string;
  metadata: Record<string, unknown>;
  occurredAt: string;
}

export interface PaymentProviderConfig {
  name: string;
  enabled: boolean;
  endpoint?: string;
}

export interface PaymentProviderResult {
  provider: string;
  status: 'initialized' | 'processing' | 'succeeded' | 'failed' | 'unavailable';
  providerReference?: string;
  paymentUrl?: string;
  failureCode?: string;
}

export interface BillingRepository {
  createBilling(record: BillingRecord): Promise<BillingRecord>;
  getBilling(userId: string, billingId: string): Promise<BillingRecord | undefined>;
  getBillingByTransaction(userId: string, transactionId: string): Promise<BillingRecord | undefined>;
  updateBilling(record: BillingRecord): Promise<BillingRecord>;
  createRevenue(record: RevenueAllocation): Promise<RevenueAllocation>;
  getRevenue(transactionId: string): Promise<RevenueAllocation | undefined>;
  createRefund(record: RefundRecord): Promise<RefundRecord>;
  listRefunds(transactionId: string): Promise<RefundRecord[]>;
  createReconciliation(record: ReconciliationRecord): Promise<ReconciliationRecord>;
  updateReconciliation(record: ReconciliationRecord): Promise<ReconciliationRecord>;
  getReconciliation(transactionId: string): Promise<ReconciliationRecord | undefined>;
  addAudit(event: FinancialAuditEvent): Promise<FinancialAuditEvent>;
  listAudit(transactionId: string): Promise<FinancialAuditEvent[]>;
}
