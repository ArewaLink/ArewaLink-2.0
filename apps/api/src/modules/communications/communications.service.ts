import { randomInt } from 'node:crypto';
import { AuthStore } from '../auth/auth.store.ts';
import { AuthValidator } from '../auth/auth.validator.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { AbuseControlService } from '../abuse/abuse.service.ts';
import { AnalyticsService } from '../analytics/analytics.service.ts';
import {
  CommunicationChannel,
  CommunicationProviderResult,
  CommunicationType,
  OtpChallenge,
  OtpPurpose,
  OtpRequestResult,
  OtpVerificationResult,
  RequestOtpDTO,
  TransactionalCommunication,
  VerifyOtpDTO,
} from '../../../../../packages/shared-types/src/communications.ts';
import { AnalyticsEventIngestion } from '../../../../../packages/shared-types/src/analytics.ts';
import { CommunicationsRepository, InMemoryCommunicationsRepository, StoredOtpChallenge } from './communications.repository.ts';
import { EnvironmentEmailProvider, EnvironmentSmsProvider, TransactionalCommunicationProvider } from './communications.providers.ts';

export interface CommunicationAnalyticsSink {
  ingest(requesterUserId: string | undefined, event: AnalyticsEventIngestion): Promise<unknown>;
}

const OTP_LENGTH = 6;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_REQUEST_POLICY = { id: 'step50_otp_request', maxRequests: 3, windowMs: 15 * 60_000, penaltyThreshold: 2, penaltyMs: 5 * 60_000, scope: ['account', 'ip'] as const };
const OTP_VERIFY_POLICY = { id: 'step50_otp_verify', maxRequests: 5, windowMs: 15 * 60_000, penaltyThreshold: 2, penaltyMs: 5 * 60_000, scope: ['account', 'resource'] as const };

const templates: Record<string, { type: CommunicationType; channel: CommunicationChannel; subject?: string; body: string; variables: string[] }> = {
  accountVerificationEmail: { type: 'account_verification', channel: 'email', subject: 'Verify your ArewaLink account', body: 'Your ArewaLink verification code is {{code}}. It expires in {{minutes}} minutes.', variables: ['code', 'minutes'] },
  accountVerificationSms: { type: 'account_verification', channel: 'sms', body: 'ArewaLink verification code: {{code}}. Expires in {{minutes}} minutes.', variables: ['code', 'minutes'] },
  loginVerificationEmail: { type: 'login_verification', channel: 'email', subject: 'Your ArewaLink login code', body: 'Your ArewaLink login verification code is {{code}}. It expires in {{minutes}} minutes.', variables: ['code', 'minutes'] },
  loginVerificationSms: { type: 'login_verification', channel: 'sms', body: 'ArewaLink login code: {{code}}. Expires in {{minutes}} minutes.', variables: ['code', 'minutes'] },
  passwordResetEmail: { type: 'password_reset', channel: 'email', subject: 'Reset your ArewaLink password', body: 'Your ArewaLink password reset code is {{code}}. It expires in {{minutes}} minutes.', variables: ['code', 'minutes'] },
  passwordResetSms: { type: 'password_reset', channel: 'sms', body: 'ArewaLink password reset code: {{code}}. Expires in {{minutes}} minutes.', variables: ['code', 'minutes'] },
  securityConfirmationEmail: { type: 'security_notification', channel: 'email', subject: 'ArewaLink security confirmation', body: 'Your ArewaLink security confirmation code is {{code}}. It expires in {{minutes}} minutes.', variables: ['code', 'minutes'] },
  securityConfirmationSms: { type: 'security_notification', channel: 'sms', body: 'ArewaLink security code: {{code}}. Expires in {{minutes}} minutes.', variables: ['code', 'minutes'] },
};

export class CommunicationsService {
  private readonly abuse: AbuseControlService;
  private readonly providers: Record<CommunicationChannel, TransactionalCommunicationProvider>;

  constructor(
    private readonly store: AuthStore = AuthStore.getInstance(),
    private readonly repository: CommunicationsRepository = new InMemoryCommunicationsRepository(),
    providers?: Partial<Record<CommunicationChannel, TransactionalCommunicationProvider>>,
    private readonly analytics: CommunicationAnalyticsSink = new AnalyticsService(),
  ) {
    this.abuse = new AbuseControlService();
    this.providers = {
      email: providers?.email || new EnvironmentEmailProvider(),
      sms: providers?.sms || new EnvironmentSmsProvider(),
    };
  }

  public normalizeDestination(channel: CommunicationChannel, value: string): string {
    const destination = value.trim();
    if (channel === 'email') {
      const normalized = destination.toLowerCase();
      if (normalized.length > 254 || !AuthValidator.isValidEmail(normalized)) throw new Error('INVALID_EMAIL_DESTINATION');
      return normalized;
    }

    if (!AuthValidator.isValidNigerianPhone(destination)) throw new Error('INVALID_SMS_DESTINATION');
    return CryptoService.normalizeNigerianPhone(destination);
  }

  public validateProvider(channel: CommunicationChannel) {
    return this.providers[channel].validateConfiguration();
  }

  public async requestOtp(userId: string, dto: RequestOtpDTO, ip = 'unknown'): Promise<OtpRequestResult> {
    const account = this.store.findAccountById(userId);
    if (!account) throw new Error('ACCOUNT_NOT_FOUND');

    const destination = this.normalizeDestination(dto.channel, dto.destination);
    if (!this.destinationBelongsToAccount(account, dto.channel, destination)) throw new Error('DESTINATION_ACCOUNT_MISMATCH');

    const requestLimit = this.abuse.check(OTP_REQUEST_POLICY, { accountId: userId, ip });
    if (!requestLimit.allowed) throw new Error('OTP_REQUEST_RATE_LIMITED');

    const idempotencyKey = dto.idempotencyKey?.trim() || `${dto.purpose}:${dto.channel}:${destination}:${Math.floor(Date.now() / 60_000)}`;
    const existing = await this.repository.findCommunicationByIdempotency(userId, idempotencyKey);
    if (existing) {
      const existingChallenge = await this.repository.findChallengeByCommunication(existing.id);
      if (existingChallenge) return { challenge: this.publicChallenge(existingChallenge), communication: existing };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    await this.repository.invalidateActiveChallenges(userId, dto.purpose, nowIso);

    const code = this.generateOtp();
    const salt = CryptoService.randomBytesHex(16);
    const template = this.getTemplate(dto.purpose, dto.channel);
    const body = this.renderTemplate(template.body, { code, minutes: String(OTP_TTL_MS / 60_000) });
    const communication: TransactionalCommunication = {
      id: CryptoService.randomUUID(),
      userId,
      channel: dto.channel,
      type: template.type,
      destination,
      subject: template.subject,
      body: template.body,
      templateId: template.id,
      templateVariables: { minutes: String(OTP_TTL_MS / 60_000) },
      status: 'processing',
      idempotencyKey,
      createdAt: nowIso,
    };

    const savedCommunication = await this.repository.saveCommunication(communication);
    const challenge: StoredOtpChallenge = {
      id: CryptoService.randomUUID(),
      userId,
      purpose: dto.purpose,
      channel: dto.channel,
      destination,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS).toISOString(),
      maxAttempts: OTP_MAX_ATTEMPTS,
      attempts: 0,
      communicationId: savedCommunication.id,
      createdAt: nowIso,
      codeHash: this.hashOtp(code, salt),
      salt,
    };
    const savedChallenge = await this.repository.saveChallenge(challenge);

    let providerResult: CommunicationProviderResult;
    try {
      providerResult = await this.providers[dto.channel].send({ ...savedCommunication, body });
    } catch {
      providerResult = { provider: this.providers[dto.channel].name, status: 'failed', failureCode: 'PROVIDER_ERROR', failureReason: 'Provider request failed' };
    }

    const updatedCommunication = this.applyProviderResult(savedCommunication, providerResult);
    await this.repository.updateCommunication(updatedCommunication);
    await this.track(userId, 'otp_requested', { channel: dto.channel, purpose: dto.purpose, status: updatedCommunication.status });

    return { challenge: this.publicChallenge(savedChallenge), communication: updatedCommunication };
  }

  public async verifyOtp(userId: string, dto: VerifyOtpDTO, ip = 'unknown'): Promise<OtpVerificationResult> {
    const challenge = await this.repository.findChallenge(dto.challengeId);
    if (!challenge || challenge.userId !== userId) return { verified: false, challengeId: dto.challengeId, reason: 'NOT_FOUND', remainingAttempts: 0 };

    const limit = this.abuse.check(OTP_VERIFY_POLICY, { accountId: userId, resourceId: challenge.id, ip });
    if (!limit.allowed) return { verified: false, challengeId: challenge.id, reason: 'TOO_MANY_ATTEMPTS', remainingAttempts: Math.max(0, challenge.maxAttempts - challenge.attempts) };

    const now = new Date();
    if (challenge.consumedAt) return { verified: false, challengeId: challenge.id, reason: 'ALREADY_USED', remainingAttempts: 0 };
    if (challenge.invalidatedAt || new Date(challenge.expiresAt) <= now) {
      challenge.invalidatedAt = challenge.invalidatedAt || now.toISOString();
      await this.repository.updateChallenge(challenge);
      await this.track(userId, 'otp_expired', { purpose: challenge.purpose });
      return { verified: false, challengeId: challenge.id, reason: 'EXPIRED', remainingAttempts: 0 };
    }
    if (challenge.attempts >= challenge.maxAttempts) return { verified: false, challengeId: challenge.id, reason: 'TOO_MANY_ATTEMPTS', remainingAttempts: 0 };

    challenge.attempts += 1;
    const valid = /^\d{6}$/.test(dto.code) && CryptoService.timingSafeEqual(challenge.codeHash, this.hashOtp(dto.code, challenge.salt));
    if (!valid) {
      if (challenge.attempts >= challenge.maxAttempts) challenge.invalidatedAt = now.toISOString();
      await this.repository.updateChallenge(challenge);
      await this.track(userId, 'otp_failed', { purpose: challenge.purpose, attempts: challenge.attempts });
      return { verified: false, challengeId: challenge.id, reason: challenge.attempts >= challenge.maxAttempts ? 'TOO_MANY_ATTEMPTS' : 'INVALID_CODE', remainingAttempts: Math.max(0, challenge.maxAttempts - challenge.attempts) };
    }

    challenge.consumedAt = now.toISOString();
    await this.repository.updateChallenge(challenge);
    await this.track(userId, 'otp_verified', { purpose: challenge.purpose });
    return { verified: true, challengeId: challenge.id, remainingAttempts: challenge.maxAttempts - challenge.attempts };
  }

  public async listCommunications(userId: string): Promise<TransactionalCommunication[]> {
    return this.repository.listCommunications(userId);
  }

  private generateOtp(): string {
    return randomInt(0, 1_000_000).toString().padStart(OTP_LENGTH, '0');
  }

  private hashOtp(code: string, salt: string): string {
    return CryptoService.sha256(`${salt}:${code}`);
  }

  private getTemplate(purpose: OtpPurpose, channel: CommunicationChannel) {
    const purposeName = purpose.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());
    const id = `${purposeName}${channel === 'email' ? 'Email' : 'Sms'}`;
    const template = templates[id];
    if (!template) throw new Error('UNSUPPORTED_OTP_PURPOSE');
    return { ...template, id };
  }

  private renderTemplate(template: string, variables: Record<string, string>): string {
    return template.replace(/{{([a-zA-Z0-9_]+)}}/g, (_match, key: string) => this.escapeTemplateValue(variables[key] || ''));
  }

  private escapeTemplateValue(value: string): string {
    return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] || character));
  }

  private destinationBelongsToAccount(account: { email?: string; phoneNumber: string }, channel: CommunicationChannel, destination: string): boolean {
    if (channel === 'email') return Boolean(account.email && account.email.toLowerCase() === destination);
    return CryptoService.normalizeNigerianPhone(account.phoneNumber) === destination;
  }

  private publicChallenge(challenge: StoredOtpChallenge): OtpChallenge {
    const { codeHash: _codeHash, salt: _salt, ...publicChallenge } = challenge;
    return publicChallenge;
  }

  private applyProviderResult(communication: TransactionalCommunication, result: CommunicationProviderResult): TransactionalCommunication {
    return {
      ...communication,
      status: result.status,
      provider: result.provider,
      providerReference: result.providerReference,
      failureCode: result.failureCode,
      failureReason: result.failureReason,
      sentAt: result.sentAt,
      deliveredAt: result.deliveredAt,
    };
  }

  private async track(userId: string, eventName: string, properties: Record<string, unknown>): Promise<void> {
    if (!this.analytics) return;
    try {
      await this.analytics.ingest(userId, { eventName, category: 'auth', actorUserId: userId, properties, source: 'communications' });
    } catch {
      // Analytics failure must not break transactional communication.
    }
  }
}
