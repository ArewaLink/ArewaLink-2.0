import { AuthStore } from '../auth/auth.store.ts';
import {
  CreateFinancialTransactionRequest,
  FinancialTransaction,
  FinancialTransactionStatus,
  PaymentProvider,
  PaymentWebhookEvent,
} from '../../../../../packages/shared-types/src/payment.ts';
import { PostgresPaymentRepository, PaymentRepository } from './payment.repository.ts';

const transitions: Record<FinancialTransactionStatus, FinancialTransactionStatus[]> = {
  pending: ['pending', 'processing', 'successful', 'failed', 'cancelled'],
  processing: ['processing', 'successful', 'failed', 'cancelled'],
  successful: ['successful', 'reversed'],
  failed: ['failed'],
  cancelled: ['cancelled'],
  reversed: ['reversed'],
};

export class PaymentService {
  constructor(
    private store: AuthStore = AuthStore.getInstance(),
    private repository: PaymentRepository = new PostgresPaymentRepository(),
  ) {}

  async createTransaction(request: CreateFinancialTransactionRequest): Promise<FinancialTransaction> {
    this.assertAccountAccess(request.userId);
    if (request.initiatedBy && request.initiatedBy !== request.userId) throw new Error('PAYMENT_ACCESS_DENIED');
    return this.repository.createTransaction({ ...request, initiatedBy: request.initiatedBy ?? request.userId });
  }

  async getTransaction(userId: string, transactionId: string): Promise<FinancialTransaction> {
    this.assertAccountAccess(userId);
    const transaction = await this.repository.getTransaction(userId, transactionId);
    if (!transaction) throw new Error('TRANSACTION_NOT_FOUND');
    return transaction;
  }

  async getTransactionByReference(transactionReference: string): Promise<FinancialTransaction> {
    const transaction = await this.repository.getTransactionByReference(transactionReference);
    if (!transaction) throw new Error('TRANSACTION_NOT_FOUND');
    return transaction;
  }

  async listTransactions(userId: string): Promise<FinancialTransaction[]> {
    this.assertAccountAccess(userId);
    return this.repository.listTransactions(userId);
  }

  async setProviderReference(userId: string, transactionId: string, providerReference: string): Promise<FinancialTransaction> {
    this.assertAccountAccess(userId);
    return this.repository.setProviderReference(userId, transactionId, providerReference);
  }

  async applyVerifiedStatus(userId: string, transactionId: string, status: FinancialTransactionStatus, failureCode?: string, failureReason?: string): Promise<FinancialTransaction> {
    this.assertAccountAccess(userId);
    const current = await this.getTransaction(userId, transactionId);
    if (!transitions[current.status].includes(status)) throw new Error('INVALID_TRANSACTION_TRANSITION');
    if (status === 'successful' && current.walletId) return (await this.repository.settleWalletTransaction(userId, transactionId)).transaction;
    return this.repository.transitionTransaction(userId, transactionId, status, failureCode, failureReason);
  }

  async transitionTransaction(userId: string, transactionId: string, status: FinancialTransactionStatus, failureCode?: string, failureReason?: string): Promise<FinancialTransaction> {
    this.assertAccountAccess(userId);
    const current = await this.getTransaction(userId, transactionId);
    if (!transitions[current.status].includes(status)) throw new Error('INVALID_TRANSACTION_TRANSITION');
    if (status === 'successful') throw new Error('PAYMENT_SUCCESS_REQUIRES_VERIFICATION');
    return this.repository.transitionTransaction(userId, transactionId, status, failureCode, failureReason);
  }

  async settleWalletTransaction(userId: string, transactionId: string): Promise<{ transaction: FinancialTransaction; wallet: unknown }> {
    this.assertAccountAccess(userId);
    return this.repository.settleWalletTransaction(userId, transactionId);
  }

  async processWebhook(provider: PaymentProvider, signature: string | undefined, payload: Record<string, unknown>): Promise<PaymentWebhookEvent> {
    const verified = await provider.verifyWebhook(signature, payload);
    const transaction = await this.repository.getTransactionByReference(verified.transactionReference);
    if (!transaction) throw new Error('TRANSACTION_NOT_FOUND');
    return this.repository.processWebhook(provider.name, {
      providerEventReference: verified.providerEventReference,
      providerTransactionReference: verified.providerTransactionReference,
      financialTransactionId: transaction.id,
      payload: verified.payload,
    }, verified.status, verified.failureCode, verified.failureReason);
  }

  private assertAccountAccess(userId: string): void {
    if (!this.store.findAccountById(userId)) throw new Error('PAYMENT_ACCESS_DENIED');
  }
}
