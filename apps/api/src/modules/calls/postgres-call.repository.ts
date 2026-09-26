import { randomUUID } from 'node:crypto';
import { Pool, PoolClient } from 'pg';
import {
  CallEndReason,
  CallHistoryItem,
  CallHistoryQueryDTO,
  CallSession,
  CallStatus,
  CallType,
} from '../../../../../packages/shared-types/src/index.ts';
import { getDatabasePool } from '../database/database.provider.ts';

type DbClient = Pool | PoolClient;

interface CallRow {
  id: string;
  conversation_id: string;
  caller_id: string;
  recipient_id: string;
  call_type: CallType;
  status: CallStatus;
  started_at: Date | string | null;
  answered_at: Date | string | null;
  ended_at: Date | string | null;
  duration_seconds: number;
  ended_reason: CallEndReason | null;
  failure_reason: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  caller_handle: string;
  caller_name: string | null;
  caller_avatar: string | null;
  recipient_handle: string;
  recipient_name: string | null;
  recipient_avatar: string | null;
}

export class CallRepositoryError extends Error {
  constructor(message: string, public readonly statusCode: number) {
    super(message);
    this.name = 'CallRepositoryError';
  }
}

export class PostgresCallRepository {
  constructor(private readonly pool: Pool = getDatabasePool()) {}

  public async createCall(
    client: PoolClient,
    callerId: string,
    recipientId: string,
    type: CallType,
    conversationId?: string,
  ): Promise<CallSession> {
    if (!callerId || !recipientId || callerId === recipientId) {
      throw new CallRepositoryError('Caller and recipient must be different users', 400);
    }

    const accounts = await client.query<{ id: string; status: string }>(
      'SELECT id, status FROM accounts WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
      [[callerId, recipientId]],
    );
    const caller = accounts.rows.find((account) => account.id === callerId);
    const recipient = accounts.rows.find((account) => account.id === recipientId);
    if (!caller || caller.status !== 'active') throw new CallRepositoryError('Caller account not found or not active', 403);
    if (!recipient || recipient.status !== 'active') throw new CallRepositoryError('Recipient account not found or not active', 404);

    const blocked = await client.query(
      'SELECT 1 FROM user_blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1) LIMIT 1',
      [callerId, recipientId],
    );
    if (blocked.rowCount) throw new CallRepositoryError('Cannot call user: relationship blocked', 403);

    const activeCall = await client.query(
      `SELECT 1 FROM call_sessions
       WHERE (caller_id = $1::uuid OR recipient_id = $1::uuid)
         AND status IN ('initiating','ringing','accepted','connecting','connected')
       LIMIT 1`,
      [callerId],
    );
    if (activeCall.rowCount) throw new CallRepositoryError('Caller is already in an active call', 409);

    const resolvedConversationId = conversationId
      ? await this.validateConversation(client, conversationId, callerId, recipientId)
      : await this.getOrCreateDirectConversation(client, callerId, recipientId);

    const id = randomUUID();
    await client.query(
      `INSERT INTO call_sessions (id, conversation_id, caller_id, recipient_id, call_type, status)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, 'initiating')`,
      [id, resolvedConversationId, callerId, recipientId, type],
    );
    await client.query(
      `INSERT INTO call_participants (call_id, user_id, role, is_video_off, joined_at)
       VALUES ($1::uuid, $2::uuid, 'caller', $3::boolean, CURRENT_TIMESTAMP),
              ($1::uuid, $4::uuid, 'callee', $3::boolean, NULL)`,
      [id, callerId, type === CallType.AUDIO, recipientId],
    );

    const call = await this.getById(client, id);
    if (!call) throw new Error('CALL_CREATE_FAILED');
    return call;
  }

  public async transitionCall(
    client: PoolClient,
    callId: string,
    actorId: string,
    nextStatus: CallStatus,
    options: { reason?: CallEndReason; failureReason?: string; answeredAt?: string; endedAt?: string } = {},
  ): Promise<CallSession> {
    if (!isUuid(callId)) throw new CallRepositoryError('Call session not found', 404);
    const current = await client.query<Pick<CallRow, 'id' | 'status' | 'caller_id' | 'recipient_id' | 'answered_at'>>(
      'SELECT id, status, caller_id, recipient_id, answered_at FROM call_sessions WHERE id = $1::uuid FOR UPDATE',
      [callId],
    );
    const row = current.rows[0];
    if (!row) throw new CallRepositoryError('Call session not found', 404);

    const actor = await client.query<{ role: string }>('SELECT role FROM accounts WHERE id = $1::uuid', [actorId]);
    const isAdmin = ['admin', 'super_admin'].includes(actor.rows[0]?.role || '');
    if (row.caller_id !== actorId && row.recipient_id !== actorId && !isAdmin) {
      throw new CallRepositoryError('Not authorized to update this call session', 403);
    }

    const allowed = callTransitions[row.status];
    if (!allowed?.has(nextStatus)) {
      const terminal = terminalStatuses.has(row.status);
      throw new CallRepositoryError(
        terminal ? `Cannot transition call from terminal state: ${row.status}` : `Invalid call transition from ${row.status} to ${nextStatus}`,
        400,
      );
    }

    const now = new Date();
    const answeredAt = nextStatus === CallStatus.CONNECTED ? options.answeredAt || now.toISOString() : null;
    const endedAt = terminalStatuses.has(nextStatus) ? options.endedAt || now.toISOString() : null;
    const priorAnsweredAt = row.answered_at ? new Date(row.answered_at).getTime() : undefined;
    const durationSeconds = endedAt && priorAnsweredAt !== undefined
      ? Math.max(0, Math.floor((new Date(endedAt).getTime() - priorAnsweredAt) / 1000))
      : 0;

    await client.query(
      `UPDATE call_sessions
         SET status = $2::varchar, updated_at = $3::timestamptz,
           answered_at = CASE WHEN $2::varchar = 'connected'::varchar THEN COALESCE($4::timestamptz, answered_at) ELSE answered_at END,
           started_at = CASE WHEN $2::varchar = 'connected'::varchar THEN COALESCE(started_at, $4::timestamptz) ELSE started_at END,
           ended_at = CASE WHEN $5::timestamptz IS NOT NULL THEN $5::timestamptz ELSE ended_at END,
           duration_seconds = CASE WHEN $5::timestamptz IS NOT NULL THEN $6::integer ELSE duration_seconds END,
           ended_reason = CASE WHEN $5::timestamptz IS NOT NULL THEN $7 ELSE ended_reason END,
           failure_reason = COALESCE($8::text, failure_reason)
       WHERE id = $1::uuid`,
      [callId, nextStatus, now.toISOString(), answeredAt, endedAt, durationSeconds, options.reason ?? defaultEndReason(nextStatus), options.failureReason ?? null],
    );

    if (nextStatus === CallStatus.CONNECTED) {
      await client.query('UPDATE call_participants SET joined_at = COALESCE(joined_at, $2::timestamptz) WHERE call_id = $1::uuid', [callId, answeredAt]);
    }
    if (endedAt) {
      await client.query('UPDATE call_participants SET left_at = COALESCE(left_at, $2::timestamptz) WHERE call_id = $1::uuid', [callId, endedAt]);
    }

    const updated = await this.getById(client, callId);
    if (!updated) throw new Error('CALL_TRANSITION_FAILED');
    return updated;
  }

  public async getForUpdate(client: PoolClient, callId: string, actorId: string): Promise<CallSession> {
    if (!isUuid(callId)) throw new CallRepositoryError('Call session not found', 404);
    const locked = await client.query<{ id: string }>('SELECT id FROM call_sessions WHERE id = $1::uuid FOR UPDATE', [callId]);
    if (!locked.rows[0]) throw new CallRepositoryError('Call session not found', 404);
    const call = await this.getById(client, callId);
    if (!call) throw new CallRepositoryError('Call session not found', 404);
    const actor = await client.query<{ role: string }>('SELECT role FROM accounts WHERE id = $1::uuid', [actorId]);
    if (call.callerId !== actorId && call.recipientId !== actorId && !['admin', 'super_admin'].includes(actor.rows[0]?.role || '')) {
      throw new CallRepositoryError('Not authorized to access this call session', 403);
    }
    return call;
  }

  public async getForSystemUpdate(client: PoolClient, callId: string): Promise<CallSession> {
    if (!isUuid(callId)) throw new CallRepositoryError('Call session not found', 404);
    const locked = await client.query<{ id: string }>('SELECT id FROM call_sessions WHERE id = $1::uuid FOR UPDATE', [callId]);
    if (!locked.rows[0]) throw new CallRepositoryError('Call session not found', 404);
    const call = await this.getById(client, callId);
    if (!call) throw new CallRepositoryError('Call session not found', 404);
    return call;
  }

  public async updateParticipantMedia(
    client: PoolClient,
    callId: string,
    userId: string,
    isMuted?: boolean,
    isVideoOff?: boolean,
  ): Promise<void> {
    const call = await client.query<{ status: CallStatus }>('SELECT status FROM call_sessions WHERE id = $1::uuid FOR UPDATE', [callId]);
    if (!call.rows[0]) throw new CallRepositoryError('Call session not found', 404);
    if (terminalStatuses.has(call.rows[0].status)) throw new CallRepositoryError('Call session is no longer active', 400);
    const updated = await client.query(
      `UPDATE call_participants SET is_muted = COALESCE($3::boolean, is_muted), is_video_off = COALESCE($4::boolean, is_video_off)
       WHERE call_id = $1::uuid AND user_id = $2::uuid`,
      [callId, userId, isMuted ?? null, isVideoOff ?? null],
    );
    if (!updated.rowCount) throw new CallRepositoryError('Participant not found in call session', 404);
  }

  public async getForUser(callId: string, userId: string): Promise<CallSession | undefined> {
    const call = await this.getById(this.pool, callId);
    if (!call) return undefined;
    const actor = await this.pool.query<{ role: string }>('SELECT role FROM accounts WHERE id = $1::uuid', [userId]);
    if (call.callerId !== userId && call.recipientId !== userId && !['admin', 'super_admin'].includes(actor.rows[0]?.role || '')) {
      throw new CallRepositoryError('Not authorized to access this call session', 403);
    }
    return call;
  }

  public async getActiveForUser(userId: string): Promise<CallSession | undefined> {
    const result = await this.pool.query<CallRow>(
      `${callSelect} WHERE (c.caller_id = $1::uuid OR c.recipient_id = $1::uuid)
       AND c.status IN ('initiating','ringing','accepted','connecting','connected')
       ORDER BY c.created_at DESC LIMIT 1`,
      [userId],
    );
    return result.rows[0] ? mapCall(result.rows[0]) : undefined;
  }

  public async getHistory(userId: string, query: CallHistoryQueryDTO = {}): Promise<{ calls: CallHistoryItem[]; total: number }> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    const filters = [userId, query.type ?? null, query.status ?? null];
    const where = `WHERE (c.caller_id = $1::uuid OR c.recipient_id = $1::uuid)
      AND ($2::text IS NULL OR c.call_type = $2::text)
      AND ($3::text IS NULL OR c.status = $3::text)`;
    const [rows, count] = await Promise.all([
      this.pool.query<CallRow>(`${callSelect} ${where} ORDER BY c.created_at DESC LIMIT $4 OFFSET $5`, [...filters, limit, offset]),
      this.pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM call_sessions c ${where}`, filters),
    ]);
    const calls = rows.rows.map((row) => {
      const call = mapCall(row);
      const outgoing = call.callerId === userId;
      const peer = outgoing ? call.recipient : call.caller;
      return {
        id: call.id,
        conversationId: call.conversationId,
        direction: outgoing ? 'outgoing' as const : 'incoming' as const,
        type: call.type,
        status: call.status,
        durationSeconds: call.durationSeconds,
        peer: peer || { id: outgoing ? call.recipientId : call.callerId, handle: 'user', displayName: 'User' },
        startedAt: call.startedAt,
        answeredAt: call.answeredAt,
        endedAt: call.endedAt,
        createdAt: call.createdAt,
        endedReason: call.endedReason,
      };
    });
    return { calls, total: Number(count.rows[0]?.count ?? '0') };
  }

  public async getParticipants(client: DbClient, callId: string) {
    const result = await client.query(
      `SELECT user_id AS "userId", role, is_muted AS "isMuted", is_video_off AS "isVideoOff", joined_at AS "joinedAt", left_at AS "leftAt"
       FROM call_participants WHERE call_id = $1::uuid ORDER BY created_at`,
      [callId],
    );
    return result.rows;
  }

  private async validateConversation(client: PoolClient, conversationId: string, callerId: string, recipientId: string): Promise<string> {
    const result = await client.query(
      `SELECT c.id FROM conversations c
       JOIN conversation_members caller_member ON caller_member.conversation_id = c.id AND caller_member.user_id = $2::uuid AND caller_member.status = 'active'
       JOIN conversation_members recipient_member ON recipient_member.conversation_id = c.id AND recipient_member.user_id = $3::uuid AND recipient_member.status = 'active'
       WHERE c.id = $1::uuid FOR UPDATE OF c, caller_member, recipient_member`,
      [conversationId, callerId, recipientId],
    );
    if (!result.rows[0]) throw new CallRepositoryError('Both call participants must belong to this conversation', 403);
    return result.rows[0].id;
  }

  private async getOrCreateDirectConversation(client: PoolClient, callerId: string, recipientId: string): Promise<string> {
    const [first, second] = [callerId, recipientId].sort();
    const directKey = `direct:${first}:${second}`;
    let result = await client.query<{ id: string }>(
      `INSERT INTO conversations (type, created_by, direct_key) VALUES ('direct', $1::uuid, $2)
       ON CONFLICT (direct_key) WHERE (direct_key IS NOT NULL AND type = 'direct') DO NOTHING RETURNING id`,
      [callerId, directKey],
    );
    const id = result.rows[0]?.id ?? (await client.query<{ id: string }>(
      "SELECT id FROM conversations WHERE direct_key = $1 AND type = 'direct' AND status <> 'disbanded' FOR UPDATE",
      [directKey],
    )).rows[0]?.id;
    if (!id) throw new Error('Could not create or find direct conversation');
    await client.query(
      `INSERT INTO conversation_members (conversation_id, user_id, role)
       VALUES ($1::uuid, $2::uuid, 'owner'), ($1::uuid, $3::uuid, 'member')
       ON CONFLICT (conversation_id, user_id) DO NOTHING`,
      [id, callerId, recipientId],
    );
    const activeMembers = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM conversation_members
       WHERE conversation_id = $1::uuid AND user_id = ANY($2::uuid[]) AND status = 'active'`,
      [id, [callerId, recipientId]],
    );
    if (Number(activeMembers.rows[0]?.count || 0) !== 2) {
      throw new CallRepositoryError('Both call participants must belong to this conversation', 403);
    }
    return id;
  }

  private async getById(client: DbClient, callId: string): Promise<CallSession | undefined> {
    if (!isUuid(callId)) return undefined;
    const result = await client.query<CallRow>(`${callSelect} WHERE c.id = $1::uuid`, [callId]);
    return result.rows[0] ? mapCall(result.rows[0]) : undefined;
  }
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

const callSelect = `SELECT c.*, ca.handle AS caller_handle, cp.full_name AS caller_name, cp.avatar_url AS caller_avatar,
  ra.handle AS recipient_handle, rp.full_name AS recipient_name, rp.avatar_url AS recipient_avatar
  FROM call_sessions c
  JOIN accounts ca ON ca.id = c.caller_id
  LEFT JOIN profiles cp ON cp.user_id = ca.id
  JOIN accounts ra ON ra.id = c.recipient_id
  LEFT JOIN profiles rp ON rp.user_id = ra.id`;

const terminalStatuses = new Set<CallStatus>([
  CallStatus.ENDED, CallStatus.DECLINED, CallStatus.BUSY, CallStatus.CANCELLED, CallStatus.TIMEOUT,
]);

const callTransitions: Partial<Record<CallStatus, Set<CallStatus>>> = {
  [CallStatus.INITIATING]: new Set([CallStatus.RINGING, CallStatus.ACCEPTED, CallStatus.DECLINED, CallStatus.CANCELLED, CallStatus.BUSY, CallStatus.TIMEOUT, CallStatus.ENDED]),
  [CallStatus.RINGING]: new Set([CallStatus.ACCEPTED, CallStatus.DECLINED, CallStatus.CANCELLED, CallStatus.BUSY, CallStatus.TIMEOUT, CallStatus.ENDED]),
  [CallStatus.ACCEPTED]: new Set([CallStatus.CONNECTING, CallStatus.CONNECTED, CallStatus.ENDED]),
  [CallStatus.CONNECTING]: new Set([CallStatus.CONNECTED, CallStatus.ENDED]),
  [CallStatus.CONNECTED]: new Set([CallStatus.ENDED]),
};

function defaultEndReason(status: CallStatus): CallEndReason | null {
  switch (status) {
    case CallStatus.DECLINED: return CallEndReason.DECLINED;
    case CallStatus.BUSY: return CallEndReason.BUSY;
    case CallStatus.CANCELLED: return CallEndReason.CANCELLED;
    case CallStatus.TIMEOUT: return CallEndReason.TIMEOUT;
    case CallStatus.ENDED: return CallEndReason.NORMAL;
    default: return null;
  }
}

function mapCall(row: CallRow): CallSession {
  const iso = (value: Date | string | null | undefined) => value == null ? undefined : new Date(value).toISOString();
  return {
    id: row.id,
    conversationId: row.conversation_id,
    callerId: row.caller_id,
    recipientId: row.recipient_id,
    caller: { id: row.caller_id, handle: row.caller_handle, displayName: row.caller_name || row.caller_handle, avatarUrl: row.caller_avatar || undefined },
    recipient: { id: row.recipient_id, handle: row.recipient_handle, displayName: row.recipient_name || row.recipient_handle, avatarUrl: row.recipient_avatar || undefined },
    type: row.call_type,
    status: row.status,
    startedAt: iso(row.started_at),
    answeredAt: iso(row.answered_at),
    endedAt: iso(row.ended_at),
    durationSeconds: Number(row.duration_seconds),
    endedReason: row.ended_reason || undefined,
    failureReason: row.failure_reason || undefined,
    createdAt: iso(row.created_at)!,
    updatedAt: iso(row.updated_at)!,
  };
}