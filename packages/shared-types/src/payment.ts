export type FinancialTransactionType = 'funding' | 'payment' | 'refund' | 'adjustment' | 'authorization' | 'reversal';
export type FinancialTransactionDirection = 'credit' | 'debit';
export type FinancialTransactionStatus = 'pending' | 'processing' | 'successful' | 'failed' | 'cancelled' | 'reversed';
export type PaymentWebhookStatus = 'received' | 'processing' | 'processed' | 'failed';

export interface FinancialTransaction {
  id: string;
  userId: string;
  walletId?: string;
  transactionReference: string;
  idempotencyKey: string;
  providerName?: string;
  providerReference?: string;
  transactionType: FinancialTransactionType;
  direction: FinancialTransactionDirection;
  status: FinancialTransactionStatus;
  amountMinor: bigint;
  currency: string;
  description?: string;
  metadata: Record<string, unknown>;
  failureCode?: string;
  failureReason?: string;
  initiatedBy?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface CreateFinancialTransactionRequest {
  userId: string;
  walletId?: string;
  transactionReference: string;
  idempotencyKey: string;
  providerName?: string;
  providerReference?: string;
  transactionType: FinancialTransactionType;
  direction: FinancialTransactionDirection;
  amountMinor: bigint | number | string;
  currency?: string;
  description?: string;
  metadata?: Record<string, unknown>;
  initiatedBy?: string;
}

export interface PaymentWebhookEvent {
  id: string;
  providerName: string;
  providerEventReference: string;
  providerTransactionReference?: string;
  financialTransactionId?: string;
  status: PaymentWebhookStatus;
  payload: Record<string, unknown>;
  processingAttempts: number;
  lastError?: string;
  receivedAt: string;
  processedAt?: string;
  updatedAt: string;
}

export interface VerifiedPaymentWebhook {
  providerEventReference: string;
  providerTransactionReference?: string;
  transactionReference: string;
  status: 'processing' | 'successful' | 'failed' | 'cancelled' | 'reversed';
  failureCode?: string;
  failureReason?: string;
  payload: Record<string, unknown>;
}

export interface PaymentProvider {
  readonly name: string;
  initializePayment(request: CreateFinancialTransactionRequest): Promise<{ providerReference?: string }>;
  verifyPayment(providerReference: string): Promise<{ status: VerifiedPaymentWebhook['status']; providerReference: string }>;
  verifyWebhook(signature: string | undefined, payload: Record<string, unknown>): Promise<VerifiedPaymentWebhook>;
}
