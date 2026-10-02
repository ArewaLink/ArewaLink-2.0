import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CommunicationsService, CommunicationAnalyticsSink } from '../../apps/api/src/modules/communications/communications.service.ts';
import { TransactionalCommunicationProvider } from '../../apps/api/src/modules/communications/communications.providers.ts';
import { InMemoryCommunicationsRepository } from '../../apps/api/src/modules/communications/communications.repository.ts';
import { UnavailableCommunicationProvider } from '../../apps/api/src/modules/communications/communications.providers.ts';
import {
  CommunicationProviderConfig,
  CommunicationProviderResult,
  CommunicationChannel,
  TransactionalCommunication,
} from '../../packages/shared-types/src/communications.ts';

class CapturingProvider implements TransactionalCommunicationProvider {
  readonly name: string;
  readonly channel: CommunicationChannel;
  bodies: string[] = [];

  constructor(channel: CommunicationChannel) {
    this.channel = channel;
    this.name = `test-${channel}`;
  }

  validateConfiguration(): CommunicationProviderConfig {
    return { enabled: true, provider: this.name, sender: `test@${this.channel}.local` };
  }

  async send(communication: TransactionalCommunication): Promise<CommunicationProviderResult> {
    this.bodies.push(communication.body);
    return { provider: this.name, status: 'sent', providerReference: `provider_${this.bodies.length}`, sentAt: new Date().toISOString() };
  }
}

class CapturingAnalytics implements CommunicationAnalyticsSink {
  events: Array<{ eventName: string; properties: Record<string, unknown> }> = [];

  async ingest(_userId: string | undefined, event: any): Promise<void> {
    this.events.push({ eventName: event.eventName, properties: event.properties });
  }
}

export async function testStep50EmailSmsOtp(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 50: Email/SMS/OTP & Transactional Communications';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const repository = new InMemoryCommunicationsRepository();
    const email = new CapturingProvider('email');
    const sms = new CapturingProvider('sms');
    const analytics = new CapturingAnalytics();
    const service = new CommunicationsService(store, repository, { email, sms }, analytics);
    const userId = 'a1111111-1111-4111-8111-111111111111';
    const otherUserId = 'a2222222-2222-4222-8222-222222222222';

    if (service.normalizeDestination('email', 'Amina.Yusuf@ArewaLink.ng') !== 'amina.yusuf@arewalink.ng') throw new Error('Email normalization failed');
    if (service.normalizeDestination('sms', '+234 801 234 5678') !== '+2348012345678') throw new Error('SMS normalization failed');
    for (const [channel, destination] of [['email', 'bad-email'], ['sms', '12345'] as const]) {
      try {
        service.normalizeDestination(channel as CommunicationChannel, destination);
        throw new Error(`Invalid ${channel} destination was accepted`);
      } catch (error: any) {
        if (!String(error.message).startsWith('INVALID_')) throw error;
      }
    }

    const request = await service.requestOtp(userId, {
      purpose: 'account_verification',
      channel: 'email',
      destination: 'amina.yusuf@arewalink.ng',
      idempotencyKey: 'step50-email-1',
    });
    if (request.communication.status !== 'sent') throw new Error('Configured email provider did not report sent state');
    if (request.communication.body.includes('{{code}}') === false) throw new Error('Stored communication did not retain safe template body');
    if (JSON.stringify(request).match(/\b\d{6}\b/)) throw new Error('OTP crossed the normal response boundary');
    if (!email.bodies[0].match(/\b\d{6}\b/)) throw new Error('Provider did not receive a six-digit OTP');
    if (analytics.events.some((event) => JSON.stringify(event).match(/\b\d{6}\b/))) throw new Error('OTP crossed the analytics boundary');

    const idempotent = await service.requestOtp(userId, {
      purpose: 'account_verification',
      channel: 'email',
      destination: 'amina.yusuf@arewalink.ng',
      idempotencyKey: 'step50-email-1',
    });
    if (idempotent.challenge.id !== request.challenge.id || email.bodies.length !== 1) throw new Error('Communication idempotency failed');

    const code = email.bodies[0].match(/\b\d{6}\b/)![0];
    const verified = await service.verifyOtp(userId, { challengeId: request.challenge.id, code });
    if (!verified.verified) throw new Error(`Valid OTP was rejected: ${verified.reason}`);
    const replay = await service.verifyOtp(userId, { challengeId: request.challenge.id, code });
    if (replay.verified || replay.reason !== 'ALREADY_USED') throw new Error('OTP was reusable after successful verification');

    const smsRequest = await service.requestOtp(userId, {
      purpose: 'login_verification',
      channel: 'sms',
      destination: '08012345678',
      idempotencyKey: 'step50-sms-1',
    });
    const smsCode = sms.bodies[0].match(/\b\d{6}\b/)![0];
    if ((await service.verifyOtp(otherUserId, { challengeId: smsRequest.challenge.id, code: smsCode })).reason !== 'NOT_FOUND') throw new Error('OTP account binding failed');

    const stored = await repository.findChallenge(smsRequest.challenge.id);
    if (!stored) throw new Error('OTP challenge was not persisted');
    stored.expiresAt = new Date(Date.now() - 1000).toISOString();
    await repository.updateChallenge(stored);
    if ((await service.verifyOtp(userId, { challengeId: smsRequest.challenge.id, code: smsCode })).reason !== 'EXPIRED') throw new Error('Expired OTP was accepted');

    const limitedRequest = await service.requestOtp(otherUserId, {
      purpose: 'password_reset',
      channel: 'sms',
      destination: '08023456789',
      idempotencyKey: 'step50-attempts-1',
    });
    for (let attempt = 0; attempt < 5; attempt += 1) await service.verifyOtp(otherUserId, { challengeId: limitedRequest.challenge.id, code: '000000' });
    const tooMany = await service.verifyOtp(otherUserId, { challengeId: limitedRequest.challenge.id, code: '000000' });
    if (tooMany.reason !== 'TOO_MANY_ATTEMPTS') throw new Error('OTP attempt limit was not enforced');

    const unavailableAnalytics = new CapturingAnalytics();
    const unavailable = new CommunicationsService(
      store,
      new InMemoryCommunicationsRepository(),
      {
        email: new UnavailableCommunicationProvider('email'),
        sms: new UnavailableCommunicationProvider('sms'),
      },
      unavailableAnalytics,
    );
    const unavailableResult = await unavailable.requestOtp(userId, {
      purpose: 'security_confirmation',
      channel: 'email',
      destination: 'amina.yusuf@arewalink.ng',
      idempotencyKey: 'step50-unavailable-1',
    });
    if (unavailableResult.communication.status !== 'unavailable') throw new Error('Unavailable provider was reported as successful');

    const rateLimited = new CommunicationsService(store, new InMemoryCommunicationsRepository(), { email, sms }, analytics);
    for (let index = 0; index < 4; index += 1) {
      try {
        await rateLimited.requestOtp(otherUserId, { purpose: 'login_verification', channel: 'email', destination: 'admin.sadiq@arewalink.ng', idempotencyKey: `step50-rate-${index}` }, 'step50-rate-ip');
      } catch (error: any) {
        if (index < 3 || error.message !== 'OTP_REQUEST_RATE_LIMITED') throw error;
      }
    }

    if (!analytics.events.some((event) => event.eventName === 'otp_requested') || !analytics.events.some((event) => event.eventName === 'otp_verified')) throw new Error('Analytics integration did not record OTP lifecycle events');
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}
