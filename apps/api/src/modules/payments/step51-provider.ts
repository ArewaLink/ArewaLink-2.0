import { createHmac, timingSafeEqual } from 'node:crypto';
import { CreateFinancialTransactionRequest, PaymentProvider, VerifiedPaymentWebhook } from '../../../../../packages/shared-types/src/payment.ts';
import { PaymentProviderConfig, PaymentProviderResult } from '../../../../../packages/shared-types/src/billing.ts';

export interface Step51PaymentProvider extends PaymentProvider {
  validateConfiguration(): PaymentProviderConfig;
  initialize(request: CreateFinancialTransactionRequest): Promise<PaymentProviderResult>;
  refundPayment?(providerReference: string, amountMinor: bigint): Promise<PaymentProviderResult>;
}

export class EnvironmentPaymentProvider implements Step51PaymentProvider {
  readonly name: string;
  private readonly secret?: string;
  private readonly endpoint?: string;

  constructor(name: string) {
    this.name = name;
    this.secret = process.env[`${name.toUpperCase()}_SECRET_KEY`] || process.env[`${name.toUpperCase()}_WEBHOOK_SECRET`];
    this.endpoint = process.env[`${name.toUpperCase()}_ENDPOINT`];
  }

  validateConfiguration(): PaymentProviderConfig {
    return { name: this.name, enabled: Boolean(this.secret), endpoint: this.endpoint };
  }

  async initialize(request: CreateFinancialTransactionRequest): Promise<PaymentProviderResult> {
    if (!this.validateConfiguration().enabled) return { provider: this.name, status: 'unavailable', failureCode: 'PROVIDER_NOT_CONFIGURED' };
    return { provider: this.name, status: 'unavailable', failureCode: 'PROVIDER_ADAPTER_NOT_ENABLED' };
  }

  async initializePayment(request: CreateFinancialTransactionRequest): Promise<{ providerReference?: string }> {
    const result = await this.initialize(request);
    if (result.status !== 'initialized') return {};
    return { providerReference: result.providerReference };
  }

  async verifyPayment(providerReference: string): Promise<{ status: VerifiedPaymentWebhook['status']; providerReference: string }> {
    if (!this.validateConfiguration().enabled) throw new Error('PROVIDER_NOT_CONFIGURED');
    return { status: 'processing', providerReference };
  }

  async refundPayment(): Promise<PaymentProviderResult> {
    return { provider: this.name, status: 'unavailable', failureCode: 'REFUND_PROVIDER_NOT_CONFIGURED' };
  }

  async verifyWebhook(signature: string | undefined, payload: Record<string, unknown>): Promise<VerifiedPaymentWebhook> {
    const config = this.validateConfiguration();
    if (!config.enabled || !this.secret) throw new Error('PROVIDER_NOT_CONFIGURED');
    const provided = (signature || '').trim();
    const expected = createHmac('sha256', this.secret).update(JSON.stringify(payload)).digest('hex');
    if (provided.length !== expected.length || !timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) throw new Error('INVALID_PROVIDER_SIGNATURE');
    const data = payload as Record<string, any>;
    const status = data.status;
    if (!['processing', 'successful', 'failed', 'cancelled', 'reversed'].includes(status)) throw new Error('INVALID_PROVIDER_PAYLOAD');
    if (typeof data.providerEventReference !== 'string' || typeof data.transactionReference !== 'string') throw new Error('INVALID_PROVIDER_PAYLOAD');
    return {
      providerEventReference: data.providerEventReference,
      providerTransactionReference: typeof data.providerTransactionReference === 'string' ? data.providerTransactionReference : undefined,
      transactionReference: data.transactionReference,
      status,
      failureCode: typeof data.failureCode === 'string' ? data.failureCode : undefined,
      failureReason: typeof data.failureReason === 'string' ? data.failureReason : undefined,
      payload,
    };
  }
}
