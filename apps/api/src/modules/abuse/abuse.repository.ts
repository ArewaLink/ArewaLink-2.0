import { AbuseEvent } from '../../../../../packages/shared-types/src/index.ts';

export interface AbuseRepository {
  recordEvent(event: AbuseEvent): Promise<void>;
  listEvents(accountId?: string): Promise<AbuseEvent[]>;
}

export class InMemoryAbuseRepository implements AbuseRepository {
  private events: AbuseEvent[] = [];
  async recordEvent(event: AbuseEvent): Promise<void> { this.events.push(structuredClone(event)); }
  async listEvents(accountId?: string): Promise<AbuseEvent[]> { return this.events.filter(event => !accountId || event.accountId === accountId).map(event => structuredClone(event)); }
}