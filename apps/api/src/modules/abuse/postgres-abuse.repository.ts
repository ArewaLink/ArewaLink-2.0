import { Pool } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import { AbuseEvent } from '../../../../../packages/shared-types/src/index.ts';
import { AbuseRepository } from './abuse.repository.ts';

export class PostgresAbuseRepository implements AbuseRepository {
  constructor(private pool: Pool = getDatabasePool()) {}
  async recordEvent(event: AbuseEvent): Promise<void> { await this.pool.query('INSERT INTO abuse_events (id, policy_id, decision, account_id, device_id, session_id, ip_address, resource_id, occurred_at, expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [event.id, event.policyId, event.decision, event.accountId || null, event.deviceId || null, event.sessionId || null, event.ip || null, event.resourceId || null, event.occurredAt, event.expiresAt || null]); }
  async listEvents(accountId?: string): Promise<AbuseEvent[]> { const result = await this.pool.query('SELECT * FROM abuse_events WHERE ($1::uuid IS NULL OR account_id=$1) ORDER BY occurred_at DESC', [accountId || null]); return result.rows.map(row => ({ id: row.id, policyId: row.policy_id, decision: row.decision, accountId: row.account_id || undefined, deviceId: row.device_id || undefined, sessionId: row.session_id || undefined, ip: row.ip_address || undefined, resourceId: row.resource_id || undefined, occurredAt: row.occurred_at.toISOString(), expiresAt: row.expires_at?.toISOString() })); }
}