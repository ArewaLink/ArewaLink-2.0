import { queryDatabase } from '../database/database.provider.ts';

export interface PresenceRepository {
  persistLastSeen(userId: string, timestamp: string): Promise<void> | void;
}

export class InMemoryPresenceRepository implements PresenceRepository {
  private lastSeen = new Map<string, string>();

  persistLastSeen(userId: string, timestamp: string): void {
    this.lastSeen.set(userId, timestamp);
  }

  getLastSeen(userId: string): string | undefined {
    return this.lastSeen.get(userId);
  }
}

export class PostgresPresenceRepository implements PresenceRepository {
  async persistLastSeen(userId: string, timestamp: string): Promise<void> {
    await queryDatabase(
      'UPDATE accounts SET last_seen_at = $2::timestamptz, updated_at = GREATEST(updated_at, $2::timestamptz) WHERE id = $1::uuid',
      [userId, timestamp]
    );
  }
}
