import { getDatabasePool } from '../database/database.provider.ts';
import { StartLiveLocationDTO, UpdateLiveLocationDTO } from '../../../../../packages/shared-types/src/index.ts';

export interface LocationRepository {
  start(ownerId: string, dto: StartLiveLocationDTO): Promise<unknown>;
  get(sessionId: string, viewerId: string): Promise<unknown | null>;
  update(ownerId: string, dto: UpdateLiveLocationDTO): Promise<unknown | null>;
  end(ownerId: string, sessionId: string): Promise<unknown | null>;
}

export class PostgresLocationRepository implements LocationRepository {
  async start(ownerId: string, dto: StartLiveLocationDTO) {
    const duration = Math.min(Math.max(Math.floor(dto.durationMinutes || 30), 1), 120);
    const result = await getDatabasePool().query(`
      INSERT INTO live_location_sessions(id, conversation_id, owner_id, expires_at, latitude, longitude, accuracy, location_recorded_at)
      SELECT gen_random_uuid(), c.id, $1, CURRENT_TIMESTAMP + ($2::int * INTERVAL '1 minute'), $3, $4, $5, CURRENT_TIMESTAMP
      FROM conversations c
      WHERE c.id = $6
        AND EXISTS (SELECT 1 FROM conversation_members m WHERE m.conversation_id = c.id AND m.user_id = $1)
        AND NOT EXISTS (SELECT 1 FROM live_location_sessions s WHERE s.conversation_id = c.id AND s.owner_id = $1 AND s.state = 'active' AND s.expires_at > CURRENT_TIMESTAMP)
      RETURNING id, conversation_id AS "conversationId", owner_id AS "ownerId", state,
        started_at AS "startedAt", expires_at AS "expiresAt", created_at AS "createdAt", updated_at AS "updatedAt",
        latitude, longitude, accuracy, location_recorded_at AS "recordedAt"
    `, [ownerId, duration, dto.initialLocation.latitude, dto.initialLocation.longitude, dto.initialLocation.accuracy ?? null, dto.conversationId]);
    if (!result.rows[0]) throw new Error('Unable to create authorized live-location session');
    return this.map(result.rows[0]);
  }

  async get(sessionId: string, viewerId: string) {
    const result = await getDatabasePool().query(`
      SELECT s.id, s.conversation_id AS "conversationId", s.owner_id AS "ownerId", s.state,
        s.started_at AS "startedAt", s.expires_at AS "expiresAt", s.ended_at AS "endedAt",
        s.created_at AS "createdAt", s.updated_at AS "updatedAt", s.latitude, s.longitude,
        s.accuracy, s.location_recorded_at AS "recordedAt"
      FROM live_location_sessions s
      WHERE s.id = $1 AND s.state = 'active' AND s.expires_at > CURRENT_TIMESTAMP
        AND EXISTS (SELECT 1 FROM conversation_members m WHERE m.conversation_id = s.conversation_id AND m.user_id = $2)
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = s.owner_id AND b.blocked_id = $2) OR (b.blocker_id = $2 AND b.blocked_id = s.owner_id))
    `, [sessionId, viewerId]);
    return result.rows[0] ? this.map(result.rows[0]) : null;
  }

  async update(ownerId: string, dto: UpdateLiveLocationDTO) {
    const result = await getDatabasePool().query(`
      UPDATE live_location_sessions
      SET latitude = $3, longitude = $4, accuracy = $5, location_recorded_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND owner_id = $2 AND state = 'active' AND expires_at > CURRENT_TIMESTAMP
        AND (location_recorded_at = started_at OR updated_at <= $6::timestamptz)
      RETURNING id, conversation_id AS "conversationId", owner_id AS "ownerId", state,
        started_at AS "startedAt", expires_at AS "expiresAt", ended_at AS "endedAt",
        created_at AS "createdAt", updated_at AS "updatedAt", latitude, longitude, accuracy,
        location_recorded_at AS "recordedAt"
    `, [dto.sessionId, ownerId, dto.location.latitude, dto.location.longitude, dto.location.accuracy ?? null, new Date(Date.now() - 5000).toISOString()]);
    return result.rows[0] ? this.map(result.rows[0]) : null;
  }

  async end(ownerId: string, sessionId: string) {
    const result = await getDatabasePool().query(`
      UPDATE live_location_sessions SET state = 'ended', ended_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND owner_id = $2 AND state = 'active'
      RETURNING id, conversation_id AS "conversationId", owner_id AS "ownerId", state,
        started_at AS "startedAt", expires_at AS "expiresAt", ended_at AS "endedAt",
        created_at AS "createdAt", updated_at AS "updatedAt", latitude, longitude, accuracy,
        location_recorded_at AS "recordedAt"
    `, [sessionId, ownerId]);
    return result.rows[0] ? this.map(result.rows[0]) : null;
  }

  private map(row: Record<string, unknown>) {
    const session = { id: String(row.id), conversationId: String(row.conversationId), ownerId: String(row.ownerId), state: String(row.state) as 'active' | 'ended' | 'expired', startedAt: new Date(String(row.startedAt)).toISOString(), expiresAt: new Date(String(row.expiresAt)).toISOString(), endedAt: row.endedAt ? new Date(String(row.endedAt)).toISOString() : undefined, createdAt: new Date(String(row.createdAt)).toISOString(), updatedAt: new Date(String(row.updatedAt)).toISOString(), latestLocation: row.latitude === null || row.latitude === undefined ? undefined : { latitude: Number(row.latitude), longitude: Number(row.longitude), accuracy: row.accuracy === null || row.accuracy === undefined ? undefined : Number(row.accuracy), recordedAt: new Date(String(row.recordedAt)).toISOString() } };
    return session;
  }
}
