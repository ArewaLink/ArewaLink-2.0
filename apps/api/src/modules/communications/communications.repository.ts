import {
  OtpChallenge,
  TransactionalCommunication,
} from '../../../../../packages/shared-types/src/communications.ts';

export interface StoredOtpChallenge extends OtpChallenge {
  codeHash: string;
  salt: string;
}

export interface CommunicationsRepository {
  saveCommunication(communication: TransactionalCommunication): Promise<TransactionalCommunication>;
  findCommunicationByIdempotency(userId: string, idempotencyKey: string): Promise<TransactionalCommunication | undefined>;
  updateCommunication(communication: TransactionalCommunication): Promise<TransactionalCommunication>;
  saveChallenge(challenge: StoredOtpChallenge): Promise<StoredOtpChallenge>;
  findChallenge(challengeId: string): Promise<StoredOtpChallenge | undefined>;
  findChallengeByCommunication(communicationId: string): Promise<StoredOtpChallenge | undefined>;
  invalidateActiveChallenges(userId: string, purpose: OtpChallenge['purpose'], now: string): Promise<void>;
  updateChallenge(challenge: StoredOtpChallenge): Promise<StoredOtpChallenge>;
  listCommunications(userId: string): Promise<TransactionalCommunication[]>;
}

export class InMemoryCommunicationsRepository implements CommunicationsRepository {
  private communications = new Map<string, TransactionalCommunication>();
  private idempotency = new Map<string, string>();
  private challenges = new Map<string, StoredOtpChallenge>();

  async saveCommunication(communication: TransactionalCommunication): Promise<TransactionalCommunication> {
    this.communications.set(communication.id, structuredClone(communication));
    this.idempotency.set(`${communication.userId}:${communication.idempotencyKey}`, communication.id);
    return structuredClone(communication);
  }

  async findCommunicationByIdempotency(userId: string, idempotencyKey: string): Promise<TransactionalCommunication | undefined> {
    const id = this.idempotency.get(`${userId}:${idempotencyKey}`);
    const communication = id ? this.communications.get(id) : undefined;
    return communication ? structuredClone(communication) : undefined;
  }

  async updateCommunication(communication: TransactionalCommunication): Promise<TransactionalCommunication> {
    this.communications.set(communication.id, structuredClone(communication));
    return structuredClone(communication);
  }

  async saveChallenge(challenge: StoredOtpChallenge): Promise<StoredOtpChallenge> {
    this.challenges.set(challenge.id, structuredClone(challenge));
    return structuredClone(challenge);
  }

  async findChallenge(challengeId: string): Promise<StoredOtpChallenge | undefined> {
    const challenge = this.challenges.get(challengeId);
    return challenge ? structuredClone(challenge) : undefined;
  }

  async findChallengeByCommunication(communicationId: string): Promise<StoredOtpChallenge | undefined> {
    const challenge = [...this.challenges.values()].find((item) => item.communicationId === communicationId);
    return challenge ? structuredClone(challenge) : undefined;
  }

  async invalidateActiveChallenges(userId: string, purpose: OtpChallenge['purpose'], now: string): Promise<void> {
    for (const challenge of this.challenges.values()) {
      if (challenge.userId === userId && challenge.purpose === purpose && !challenge.consumedAt && !challenge.invalidatedAt && challenge.expiresAt > now) {
        challenge.invalidatedAt = now;
        this.challenges.set(challenge.id, challenge);
      }
    }
  }

  async updateChallenge(challenge: StoredOtpChallenge): Promise<StoredOtpChallenge> {
    this.challenges.set(challenge.id, structuredClone(challenge));
    return structuredClone(challenge);
  }

  async listCommunications(userId: string): Promise<TransactionalCommunication[]> {
    return [...this.communications.values()]
      .filter((communication) => communication.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((communication) => structuredClone(communication));
  }
}
