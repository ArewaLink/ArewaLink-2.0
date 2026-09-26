import { Pool, PoolClient } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import { CreateVoiceRoomDTO, JoinVoiceRoomDTO, VoiceRoom, VoiceRoomParticipant } from '../../../../../packages/shared-types/src/index.ts';

type DbClient = Pool | PoolClient;

export class VoiceRoomRepositoryError extends Error {
  constructor(message: string, public readonly statusCode: number) {
    super(message);
    this.name = 'VoiceRoomRepositoryError';
  }
}

export interface VoiceRoomMutation {
  room: VoiceRoom;
  participant?: VoiceRoomParticipant;
  changed: boolean;
  eventType: 'voice-room:created' | 'voice-room:participant_joined' | 'voice-room:participant_left' | 'voice-room:participant_state_changed' | 'voice-room:ended';
}

export class PostgresVoiceRoomRepository {
  constructor(private readonly pool: Pool = getDatabasePool()) {}

  public async create(client: PoolClient, ownerId: string, dto: CreateVoiceRoomDTO): Promise<VoiceRoom> {
    const authorized = await client.query(
      `SELECT c.id FROM conversations c
       JOIN accounts a ON a.id = $2::uuid AND a.status = 'active'
      JOIN conversation_members m ON m.conversation_id = c.id AND m.user_id = a.id AND m.status = 'active'
      WHERE c.id = $1::uuid AND c.type = 'group' AND c.status <> 'disbanded' FOR UPDATE OF c, a, m`,
      [dto.conversationId, ownerId],
    );
    if (!authorized.rowCount) throw new VoiceRoomRepositoryError('Active group membership is required to create a voice room', 403);
    const result = await client.query<{ id: string }>(
      `INSERT INTO voice_rooms(id, conversation_id, owner_id, title, room_type, status)
       SELECT gen_random_uuid(), c.id, $2::uuid, $3::text, $4::text, 'created'
       FROM conversations c JOIN accounts a ON a.id = $2::uuid
       WHERE c.id = $1::uuid AND c.type = 'group' AND c.status <> 'disbanded' AND a.status = 'active'
         AND EXISTS (SELECT 1 FROM conversation_members m WHERE m.conversation_id = c.id AND m.user_id = $2::uuid AND m.status = 'active')
       RETURNING id`,
      [dto.conversationId, ownerId, dto.title?.trim() || null, dto.type],
    );
    const id = result.rows[0]?.id;
    if (!id) throw new VoiceRoomRepositoryError('Active group membership is required to create a voice room', 403);
    const room = await this.get(id, ownerId, client, false);
    if (!room) throw new Error('VOICE_ROOM_CREATE_FAILED');
    return room;
  }

  public async get(roomId: string, viewerId: string, client: DbClient = this.pool, enforceAccess = true): Promise<VoiceRoom | null> {
    if (!isUuid(roomId)) return null;
    const result = await client.query<RoomRow>(
      `SELECT r.id, r.conversation_id AS "conversationId", r.owner_id AS "ownerId", r.title,
        r.room_type AS type, r.status, r.created_at AS "createdAt", r.started_at AS "startedAt", r.ended_at AS "endedAt",
        COALESCE((SELECT json_agg(json_build_object(
          'roomId', p.room_id, 'userId', p.account_id, 'role', p.role, 'state', p.state,
          'deviceIds', p.device_ids, 'sessionIds', p.session_ids, 'isMuted', p.is_muted,
          'isVideoOff', p.is_video_off, 'joinedAt', p.joined_at, 'leftAt', p.left_at
        ) ORDER BY p.joined_at) FROM voice_room_participants p WHERE p.room_id = r.id), '[]'::json) AS participants
       FROM voice_rooms r
       WHERE r.id = $1::uuid
         AND (NOT $3::boolean OR EXISTS (SELECT 1 FROM conversation_members m WHERE m.conversation_id = r.conversation_id AND m.user_id = $2::uuid AND m.status = 'active'))
         AND (NOT $3::boolean OR EXISTS (SELECT 1 FROM conversations c WHERE c.id = r.conversation_id AND c.status <> 'disbanded'))
         AND (NOT $3::boolean OR NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = r.owner_id AND b.blocked_id = $2::uuid) OR (b.blocker_id = $2::uuid AND b.blocked_id = r.owner_id)))`,
      [roomId, viewerId, enforceAccess],
    );
    return result.rows[0] ? mapRoom(result.rows[0]) : null;
  }

  public async join(client: PoolClient, roomId: string, userId: string, dto: JoinVoiceRoomDTO): Promise<VoiceRoomMutation> {
    if (!dto.deviceId?.trim()) throw new VoiceRoomRepositoryError('Authenticated deviceId is required', 400);
    const roomResult = await client.query<RoomLockRow>('SELECT id, conversation_id, owner_id, room_type, status FROM voice_rooms WHERE id = $1::uuid FOR UPDATE', [roomId]);
    const roomRow = roomResult.rows[0];
    if (!roomRow) throw new VoiceRoomRepositoryError('Voice room not found', 404);
    if (roomRow.status === 'ended') throw new VoiceRoomRepositoryError('Voice room has ended', 410);

    const access = await client.query(
      `SELECT 1 FROM accounts a
      JOIN conversation_members m ON m.user_id = a.id AND m.conversation_id = $1::uuid AND m.status = 'active'
      JOIN conversations c ON c.id = m.conversation_id AND c.status <> 'disbanded'
       WHERE a.id = $2::uuid AND a.status = 'active'
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = $3::uuid AND b.blocked_id = $2::uuid) OR (b.blocker_id = $2::uuid AND b.blocked_id = $3::uuid))
      FOR UPDATE OF a, c, m`,
      [roomRow.conversation_id, userId, roomRow.owner_id],
    );
    if (!access.rowCount) throw new VoiceRoomRepositoryError('Active group membership is required', 403);

    const existingResult = await client.query<ParticipantRow>(
      'SELECT * FROM voice_room_participants WHERE room_id = $1::uuid AND account_id = $2::uuid FOR UPDATE',
      [roomId, userId],
    );
    const existing = existingResult.rows[0];
    if (existing?.state === 'removed') throw new VoiceRoomRepositoryError('Participant was removed from this room', 403);
    const alreadyJoined = existing?.state === 'active' && existing.device_ids.includes(dto.deviceId);
    const alreadyHasSession = !dto.sessionId || !!existing?.session_ids.includes(dto.sessionId);

    await client.query(
      `INSERT INTO voice_room_participants(room_id, account_id, role, state, device_ids, session_ids, is_video_off)
       VALUES ($1::uuid, $2::uuid, CASE WHEN $2::uuid = $3::uuid THEN 'host' ELSE 'participant' END, 'active', ARRAY[$4::text]::text[],
         CASE WHEN $5::text IS NULL THEN '{}'::text[] ELSE ARRAY[$5::text]::text[] END, $6::boolean)
       ON CONFLICT (room_id, account_id) DO UPDATE SET state = 'active', left_at = NULL,
         device_ids = CASE WHEN $4::text = ANY(voice_room_participants.device_ids) THEN voice_room_participants.device_ids ELSE array_append(voice_room_participants.device_ids, $4::text) END,
         session_ids = CASE WHEN $5::text IS NULL OR $5::text = ANY(voice_room_participants.session_ids) THEN voice_room_participants.session_ids ELSE array_append(voice_room_participants.session_ids, $5::text) END`,
      [roomId, userId, roomRow.owner_id, dto.deviceId, dto.sessionId || null, roomRow.room_type === 'voice'],
    );
    await client.query("UPDATE voice_rooms SET status = 'active', started_at = COALESCE(started_at, CURRENT_TIMESTAMP) WHERE id = $1::uuid AND status = 'created'", [roomId]);

    const room = await this.get(roomId, userId, client, false);
    const participant = room?.participants.find((item) => item.userId === userId);
    if (!room || !participant) throw new Error('VOICE_ROOM_JOIN_FAILED');
    const changed = !alreadyJoined || !alreadyHasSession || roomRow.status === 'created';
    return {
      room,
      participant,
      changed,
      eventType: !alreadyJoined && existing?.state !== 'active' ? 'voice-room:participant_joined' : 'voice-room:participant_state_changed',
    };
  }

  public async leave(client: PoolClient, roomId: string, userId: string, deviceId: string): Promise<VoiceRoomMutation> {
    const roomResult = await client.query<RoomLockRow>('SELECT id, conversation_id, owner_id, room_type, status FROM voice_rooms WHERE id = $1::uuid FOR UPDATE', [roomId]);
    if (!roomResult.rows[0]) throw new VoiceRoomRepositoryError('Voice room not found', 404);
    const participantResult = await client.query<ParticipantRow>(
      'SELECT * FROM voice_room_participants WHERE room_id = $1::uuid AND account_id = $2::uuid FOR UPDATE',
      [roomId, userId],
    );
    const participantRow = participantResult.rows[0];
    if (!participantRow) throw new VoiceRoomRepositoryError('Voice room participant not found', 404);
    if (!participantRow.device_ids.includes(deviceId)) throw new VoiceRoomRepositoryError('Device is not joined to this room', 403);

    const deviceIds = participantRow.device_ids.filter((id) => id !== deviceId);
    const left = deviceIds.length === 0;
    await client.query(
      `UPDATE voice_room_participants SET device_ids = $3::text[],
        state = CASE WHEN $4::boolean THEN 'left' ELSE state END,
        left_at = CASE WHEN $4::boolean THEN CURRENT_TIMESTAMP ELSE left_at END
       WHERE room_id = $1::uuid AND account_id = $2::uuid`,
      [roomId, userId, deviceIds, left],
    );
    const room = await this.get(roomId, userId, client, false);
    const participant = room?.participants.find((item) => item.userId === userId);
    if (!room || !participant) throw new Error('VOICE_ROOM_LEAVE_FAILED');
    return { room, participant, changed: true, eventType: left ? 'voice-room:participant_left' : 'voice-room:participant_state_changed' };
  }

  public async end(client: PoolClient, roomId: string, ownerId: string): Promise<VoiceRoomMutation> {
    const roomResult = await client.query<RoomLockRow>('SELECT id, conversation_id, owner_id, room_type, status FROM voice_rooms WHERE id = $1::uuid FOR UPDATE', [roomId]);
    const roomRow = roomResult.rows[0];
    if (!roomRow) throw new VoiceRoomRepositoryError('Voice room not found', 404);
    if (roomRow.owner_id !== ownerId) throw new VoiceRoomRepositoryError('Only the room host may end the room', 403);
    if (roomRow.status === 'ended') throw new VoiceRoomRepositoryError('Voice room has already ended', 409);

    await client.query("UPDATE voice_rooms SET status = 'ended', ended_at = CURRENT_TIMESTAMP WHERE id = $1::uuid", [roomId]);
    await client.query(
      `UPDATE voice_room_participants SET state = CASE WHEN state = 'removed' THEN state ELSE 'left' END,
        device_ids = '{}', session_ids = '{}', left_at = COALESCE(left_at, CURRENT_TIMESTAMP) WHERE room_id = $1::uuid`,
      [roomId],
    );
    const room = await this.get(roomId, ownerId, client, false);
    if (!room) throw new Error('VOICE_ROOM_END_FAILED');
    return { room, changed: true, eventType: 'voice-room:ended' };
  }

  public async canReplay(roomId: string, userId: string): Promise<boolean> {
    if (!isUuid(roomId)) return false;
    const result = await this.pool.query(
      `SELECT 1 FROM voice_rooms r
      JOIN conversation_members m ON m.conversation_id = r.conversation_id AND m.user_id = $2::uuid AND m.status = 'active'
      JOIN conversations c ON c.id = r.conversation_id AND c.status <> 'disbanded'
       WHERE r.id = $1::uuid
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = r.owner_id AND b.blocked_id = $2::uuid) OR (b.blocker_id = $2::uuid AND b.blocked_id = r.owner_id))
         AND NOT EXISTS (SELECT 1 FROM voice_room_participants p WHERE p.room_id = r.id AND p.account_id = $2::uuid AND p.state = 'removed')`,
      [roomId, userId],
    );
    return !!result.rowCount;
  }
}

interface RoomRow {
  id: string;
  conversationId: string;
  ownerId: string;
  title: string | null;
  type: VoiceRoom['type'];
  status: VoiceRoom['status'];
  createdAt: Date | string;
  startedAt: Date | string | null;
  endedAt: Date | string | null;
  participants: ParticipantRow[];
}

interface RoomLockRow {
  id: string;
  conversation_id: string;
  owner_id: string;
  room_type: VoiceRoom['type'];
  status: VoiceRoom['status'];
}

interface ParticipantRow {
  roomId?: string;
  room_id?: string;
  userId?: string;
  account_id?: string;
  role: VoiceRoomParticipant['role'];
  state: VoiceRoomParticipant['state'];
  deviceIds?: string[];
  device_ids?: string[];
  sessionIds?: string[];
  session_ids?: string[];
  isMuted?: boolean;
  is_muted?: boolean;
  isVideoOff?: boolean;
  is_video_off?: boolean;
  joinedAt?: Date | string;
  joined_at?: Date | string;
  leftAt?: Date | string | null;
  left_at?: Date | string | null;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function toIso(value: Date | string | null | undefined): string | undefined {
  return value == null ? undefined : new Date(value).toISOString();
}

function mapRoom(row: RoomRow): VoiceRoom {
  return {
    id: row.id,
    conversationId: row.conversationId,
    ownerId: row.ownerId,
    title: row.title ?? undefined,
    type: row.type,
    status: row.status,
    createdAt: toIso(row.createdAt)!,
    startedAt: toIso(row.startedAt),
    endedAt: toIso(row.endedAt),
    participants: (row.participants || []).map((item) => ({
      roomId: item.roomId ?? item.room_id ?? row.id,
      userId: item.userId ?? item.account_id!,
      role: item.role,
      state: item.state,
      deviceIds: item.deviceIds ?? item.device_ids ?? [],
      sessionIds: item.sessionIds ?? item.session_ids ?? [],
      isMuted: item.isMuted ?? item.is_muted ?? false,
      isVideoOff: item.isVideoOff ?? item.is_video_off ?? true,
      joinedAt: toIso(item.joinedAt ?? item.joined_at)!,
      leftAt: toIso(item.leftAt ?? item.left_at),
    })),
  };
}
