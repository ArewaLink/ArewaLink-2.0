import {
  CommunicationChannel,
  CommunicationProviderConfig,
  CommunicationProviderResult,
  TransactionalCommunication,
} from '../../../../../packages/shared-types/src/communications.ts';

export interface TransactionalCommunicationProvider {
  readonly channel: CommunicationChannel;
  readonly name: string;
  validateConfiguration(): CommunicationProviderConfig;
  send(communication: TransactionalCommunication): Promise<CommunicationProviderResult>;
}

abstract class EnvironmentProvider implements TransactionalCommunicationProvider {
  abstract readonly channel: CommunicationChannel;
  abstract readonly name: string;
  protected abstract environmentKeys: string[];

  validateConfiguration(): CommunicationProviderConfig {
    const enabled = this.environmentKeys.some((key) => Boolean(process.env[key]));
    return {
      enabled,
      provider: this.name,
      endpoint: process.env[`${this.name.toUpperCase()}_ENDPOINT`],
      sender: process.env[`${this.name.toUpperCase()}_SENDER`],
    };
  }

  async send(_communication: TransactionalCommunication): Promise<CommunicationProviderResult> {
    const config = this.validateConfiguration();
    if (!config.enabled) {
      return {
        provider: this.name,
        status: 'unavailable',
        failureCode: 'PROVIDER_NOT_CONFIGURED',
        failureReason: 'Transactional provider is not configured',
      };
    }

    return {
      provider: this.name,
      status: 'unavailable',
      failureCode: 'PROVIDER_ADAPTER_NOT_ENABLED',
      failureReason: 'Provider configuration exists but no live adapter is installed',
    };
  }
}

export class EnvironmentEmailProvider extends EnvironmentProvider {
  readonly channel = 'email' as const;
  readonly name = process.env.EMAIL_PROVIDER || 'email';
  protected environmentKeys = ['EMAIL_API_KEY', 'SMTP_HOST', 'SENDGRID_API_KEY', 'RESEND_API_KEY'];
}

export class EnvironmentSmsProvider extends EnvironmentProvider {
  readonly channel = 'sms' as const;
  readonly name = process.env.SMS_PROVIDER || 'sms';
  protected environmentKeys = ['SMS_API_KEY', 'TWILIO_AUTH_TOKEN', 'TERMII_API_KEY', 'AFRICASTALKING_API_KEY'];
}

export class UnavailableCommunicationProvider implements TransactionalCommunicationProvider {
  constructor(public readonly channel: CommunicationChannel, public readonly name = 'unavailable') {}

  validateConfiguration(): CommunicationProviderConfig {
    return { enabled: false, provider: this.name };
  }

  async send(): Promise<CommunicationProviderResult> {
    return {
      provider: this.name,
      status: 'unavailable',
      failureCode: 'PROVIDER_NOT_CONFIGURED',
      failureReason: 'No transactional provider configured',
    };
  }
}
