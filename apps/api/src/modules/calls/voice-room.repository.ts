import { randomUUID } from 'node:crypto';
import { getDatabasePool } from '../database/database.provider.ts';
import { CreateVoiceRoomDTO, JoinVoiceRoomDTO } from '../../../../../packages/shared-types/src/index.ts';

export interface VoiceRoomRepository {
  create(ownerId: string, dto: CreateVoiceRoomDTO): Promise<any>;
  get(roomId: string, viewerId: string): Promise<any>;
  join(roomId: string, userId: string, dto: JoinVoiceRoomDTO): Promise<any>;
  leave(roomId: string, userId: string, deviceId: string): Promise<any>;
  end(roomId: string, ownerId: string): Promise<any>;
}

export class PostgresVoiceRoomRepository implements VoiceRoomRepository {
  async create(ownerId: string, dto: CreateVoiceRoomDTO) {
    const result = await getDatabasePool().query(`
      INSERT INTO voice_rooms(id, conversation_id, owner_id, title, room_type, status)
      SELECT $1, c.id, $2, $3, $4, 'created'
      FROM conversations c
      WHERE c.id = $5 AND c.type = 'group'
        AND EXISTS (SELECT 1 FROM conversation_members m WHERE m.conversation_id = c.id AND m.user_id = $2)
      RETURNING id, conversation_id AS "conversationId", owner_id AS "ownerId", title,
        room_type AS type, status, created_at AS "createdAt", started_at AS "startedAt", ended_at AS "endedAt"
    `, [randomUUID(), ownerId, dto.title?.trim() || null, dto.type, dto.conversationId]);
    if (!result.rows[0]) throw new Error('Active group membership is required to create a voice room');
    return result.rows[0];
  }

  async get(roomId: string, viewerId: string) {
    const result = await getDatabasePool().query(`
      SELECT r.id, r.conversation_id AS "conversationId", r.owner_id AS "ownerId", r.title,
        r.room_type AS type, r.status, r.created_at AS "createdAt", r.started_at AS "startedAt", r.ended_at AS "endedAt",
        COALESCE((SELECT json_agg(json_build_object(
          'roomId', p.room_id, 'userId', p.account_id, 'role', p.role, 'state', p.state,
          'isMuted', p.is_muted, 'isVideoOff', p.is_video_off, 'joinedAt', p.joined_at, 'leftAt', p.left_at
        ) ORDER BY p.joined_at) FROM voice_room_participants p WHERE p.room_id = r.id), '[]'::json) AS participants
      FROM voice_rooms r
      WHERE r.id = $1
        AND EXISTS (SELECT 1 FROM conversation_members m WHERE m.conversation_id = r.conversation_id AND m.user_id = $2)
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = r.owner_id AND b.blocked_id = $2) OR (b.blocker_id = $2 AND b.blocked_id = r.owner_id))
    `, [roomId, viewerId]);
    return result.rows[0] || null;
  }

  async join(roomId: string, userId: string, dto: JoinVoiceRoomDTO) {
    const client = await getDatabasePool().connect();
    try {
      await client.query('BEGIN');
      const room = await client.query(`SELECT * FROM voice_rooms WHERE id = $1 FOR UPDATE`, [roomId]);
      if (!room.rows[0] || room.rows[0].status === 'ended') throw new Error('Voice room has ended or does not exist');
      const access = await client.query(`
        SELECT 1 FROM conversation_members m
        WHERE m.conversation_id = $1 AND m.user_id = $2
          AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = $3 AND b.blocked_id = $2) OR (b.blocker_id = $2 AND b.blocked_id = $3))
      `, [room.rows[0].conversation_id, userId, room.rows[0].owner_id]);
      if (!access.rows[0]) throw new Error('Active group membership is required');
      await client.query(`
        INSERT INTO voice_room_participants(room_id, account_id, role, state, device_ids, session_ids, is_video_off)
        VALUES ($1::uuid, $2::uuid, CASE WHEN $2::uuid = $3::uuid THEN 'host' ELSE 'participant' END, 'active', ARRAY[$4::text]::text[], CASE WHEN $5::text IS NULL THEN '{}'::text[] ELSE ARRAY[$5::text]::text[] END, $6::boolean)
        ON CONFLICT (room_id, account_id) DO UPDATE SET state = 'active', left_at = NULL,
          device_ids = CASE WHEN $4::text = ANY(voice_room_participants.device_ids) THEN voice_room_participants.device_ids ELSE array_append(voice_room_participants.device_ids, $4::text) END,
          session_ids = CASE WHEN $5::text IS NULL OR $5::text = ANY(voice_room_participants.session_ids) THEN voice_room_participants.session_ids ELSE array_append(voice_room_participants.session_ids, $5::text) END
      `, [roomId, userId, room.rows[0].owner_id, dto.deviceId, dto.sessionId || null, room.rows[0].room_type === 'voice']);
      await client.query(`UPDATE voice_rooms SET status = 'active', started_at = COALESCE(started_at, CURRENT_TIMESTAMP) WHERE id = $1 AND status = 'created'`, [roomId]);
      await client.query('COMMIT');
      return this.get(roomId, userId);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async leave(roomId: string, userId: string, deviceId: string) {
    const result = await getDatabasePool().query(`
      UPDATE voice_room_participants
      SET device_ids = array_remove(device_ids, $3),
          state = CASE WHEN cardinality(array_remove(device_ids, $3)) = 0 THEN 'left' ELSE state END,
          left_at = CASE WHEN cardinality(array_remove(device_ids, $3)) = 0 THEN CURRENT_TIMESTAMP ELSE left_at END
      WHERE room_id = $1 AND account_id = $2 AND $3 = ANY(device_ids)
      RETURNING room_id AS "roomId", account_id AS "userId", role, state, is_muted AS "isMuted", is_video_off AS "isVideoOff", joined_at AS "joinedAt", left_at AS "leftAt"
    `, [roomId, userId, deviceId]);
    return result.rows[0] || null;
  }

  async end(roomId: string, ownerId: string) {
    const client = await getDatabasePool().connect();
    try {
      await client.query('BEGIN');
      const room = await client.query(`UPDATE voice_rooms SET status = 'ended', ended_at = CURRENT_TIMESTAMP WHERE id = $1 AND owner_id = $2 AND status <> 'ended' RETURNING id`, [roomId, ownerId]);
      if (!room.rows[0]) throw new Error('Only the room host may end an active room');
      await client.query(`UPDATE voice_room_participants SET state = CASE WHEN state = 'removed' THEN state ELSE 'left' END, device_ids = '{}', session_ids = '{}', left_at = COALESCE(left_at, CURRENT_TIMESTAMP) WHERE room_id = $1`, [roomId]);
      await client.query('COMMIT');
      return this.get(roomId, ownerId);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
