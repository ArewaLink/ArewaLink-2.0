import { AuthGuard } from '../auth/auth.guard.ts';
import { CreateFinancialTransactionRequest, FinancialTransactionStatus, PaymentProvider } from '../../../../../packages/shared-types/src/payment.ts';
import { PaymentService } from './payment.service.ts';
import { Step51Service } from './step51.service.ts';
import { PaymentIntentRequest } from '../../../../../packages/shared-types/src/billing.ts';

export class PaymentController {
  constructor(private service: PaymentService = new PaymentService(), private billing: Step51Service = new Step51Service()) {}

  async initializePayment(header: string, request: PaymentIntentRequest): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.billing.initializePayment(auth.user.userId, request);
  }

  async verifyPayment(header: string, transactionId: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.billing.verifyPayment(auth.user.userId, transactionId);
  }

  async requestRefund(header: string, transactionId: string, body: { amountMinor: bigint | number | string; idempotencyKey: string; reason?: string }): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.billing.requestRefund(auth.user.userId, transactionId, body.amountMinor, body.idempotencyKey, body.reason);
  }

  async reconcile(header: string, transactionId: string, body: { observedAmountMinor: bigint | number | string; providerReference?: string }): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.billing.reconcile(auth.user.userId, transactionId, body.observedAmountMinor, body.providerReference);
  }

  async audit(header: string, transactionId: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.billing.listAudit(auth.user.userId, transactionId);
  }

  async processStep51Webhook(providerName: string, signature: string | undefined, payload: Record<string, unknown>): Promise<any> {
    return this.billing.processWebhook(providerName, signature, payload);
  }

  async createTransaction(header: string, request: Omit<CreateFinancialTransactionRequest, 'userId'>): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.createTransaction({ ...request, userId: auth.user.userId, initiatedBy: auth.user.userId });
  }

  async getTransaction(header: string, transactionId: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getTransaction(auth.user.userId, transactionId);
  }

  async listTransactions(header: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.listTransactions(auth.user.userId);
  }

  async transitionTransaction(header: string, transactionId: string, status: FinancialTransactionStatus, failureCode?: string, failureReason?: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.transitionTransaction(auth.user.userId, transactionId, status, failureCode, failureReason);
  }

  async processWebhook(provider: PaymentProvider, signature: string | undefined, payload: Record<string, unknown>): Promise<any> {
    return this.service.processWebhook(provider, signature, payload);
  }
}
