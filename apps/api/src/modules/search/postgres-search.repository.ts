import { Pool, PoolClient } from 'pg';
import {
  ConversationType,
  GlobalSearchQuery,
  GlobalSearchResponse,
  GlobalSearchResult,
  GlobalSearchScope,
  MessageType,
} from '../../../../../packages/shared-types/src/index.ts';
import { getDatabasePool } from '../database/database.provider.ts';
import { SearchRepository } from './search.repository.ts';

type SearchRow = {
  kind: 'user' | 'conversation' | 'group' | 'message' | 'channel' | 'community';
  score: number;
  created_at: string;
  payload: any;
};

export class PostgresSearchRepository implements SearchRepository {
  constructor(private pool: Pool | PoolClient = getDatabasePool()) { }

  async search(callerId: string, query: GlobalSearchQuery): Promise<GlobalSearchResponse> {
    const normalizedQuery = query.query.trim().toLowerCase().replace(/^@/, '');
    if (normalizedQuery.length < 2) {
      throw Object.assign(new Error('Search query must contain at least 2 characters'), { statusCode: 400 });
    }

    const limit = Math.min(Math.max(1, query.limit || 20), 50);
    const offset = Math.max(0, query.offset || 0);
    const scope = query.scope || 'all';
    const rows: SearchRow[] = [];

    if (scope === 'all' || scope === 'users') rows.push(...await this.searchUsers(callerId, normalizedQuery, limit + offset));
    if (scope === 'all' || scope === 'channels') rows.push(...await this.searchChannels(callerId, normalizedQuery, limit + offset));
    if (scope === 'all' || scope === 'communities') rows.push(...await this.searchCommunities(callerId, normalizedQuery, limit + offset));
    if (scope === 'all' || scope === 'conversations' || scope === 'groups') rows.push(...await this.searchConversations(callerId, normalizedQuery, scope, limit + offset));
    if (scope === 'all' || scope === 'messages') rows.push(...await this.searchMessages(callerId, normalizedQuery, limit + offset));

    rows.sort((left, right) => right.score - left.score || right.created_at.localeCompare(left.created_at));
    const paged = rows.slice(offset, offset + limit).map((row) => this.toResult(row));
    return {
      results: paged,
      total: rows.length,
      limit,
      offset,
      hasMore: offset + limit < rows.length,
    };
  }

  private async searchUsers(callerId: string, query: string, limit: number): Promise<SearchRow[]> {
    const result = await this.pool.query<SearchRow>(
      `SELECT 'user'::text AS kind,
              CASE WHEN LOWER(a.handle) = $1 THEN 100 WHEN LOWER(p.full_name) = $1 THEN 90 WHEN LOWER(a.handle) LIKE $1 || '%' THEN 75 ELSE 60 END AS score,
              a.updated_at::text AS created_at,
              jsonb_build_object(
                'userId', a.id, 'handle', a.handle, 'fullName', p.full_name,
                'avatarUrl', p.avatar_url, 'bio', p.bio, 'statusMessage', p.status_message,
                'role', a.role, 'isVerified', a.is_verified,
                'relationshipStatus', COALESCE((SELECT r.status::text FROM relationships r WHERE
                  ((r.requester_id = $2 AND r.addressee_id = a.id) OR (r.requester_id = a.id AND r.addressee_id = $2))
                  ORDER BY r.updated_at DESC LIMIT 1), 'none')
              ) AS payload
       FROM accounts a
       JOIN profiles p ON p.user_id = a.id
       WHERE a.status = 'active'
         AND a.id <> $2
         AND (LOWER(a.handle) LIKE '%' || $1 || '%' OR LOWER(p.full_name) LIKE '%' || $1 || '%')
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
           (b.blocker_id = $2 AND b.blocked_id = a.id) OR (b.blocker_id = a.id AND b.blocked_id = $2))
       ORDER BY score DESC, a.updated_at DESC, a.id
       LIMIT $3`,
      [query, callerId, limit]
    );
    return result.rows;
  }

  private async searchConversations(callerId: string, query: string, scope: GlobalSearchScope, limit: number): Promise<SearchRow[]> {
    const groupClause = scope === 'groups' ? `AND c.type = 'group'` : scope === 'conversations' ? `AND c.type <> 'group'` : '';
    const result = await this.pool.query<SearchRow>(
      `SELECT CASE WHEN c.type = 'group' THEN 'group' ELSE 'conversation' END::text AS kind,
              CASE WHEN LOWER(COALESCE(c.title, '')) LIKE $1 || '%' THEN 85 ELSE 55 END AS score,
              c.updated_at::text AS created_at,
              jsonb_build_object(
                'id', c.id, 'type', c.type, 'title', COALESCE(c.title, 'Conversation'),
                'description', c.description, 'avatarUrl', c.avatar_url,
                'memberCount', (SELECT COUNT(*) FROM conversation_members cm2 WHERE cm2.conversation_id = c.id AND cm2.status = 'active'),
                'ownerId', c.owner_id, 'unreadCount', 0, 'isMuted', cm.is_muted,
                'updatedAt', c.updated_at, 'createdAt', c.created_at
              ) AS payload
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = $2 AND cm.status = 'active'
       WHERE c.status <> 'disbanded'
         ${groupClause}
         AND LOWER(COALESCE(c.title, '') || ' ' || COALESCE(c.description, '')) LIKE '%' || $1 || '%'
       ORDER BY score DESC, c.updated_at DESC, c.id
       LIMIT $3`,
      [query, callerId, limit]
    );
    return result.rows;
  }

  private async searchChannels(callerId: string, query: string, limit: number): Promise<SearchRow[]> {
    const result = await this.pool.query<SearchRow>(
      `SELECT 'channel'::text AS kind,
                CASE WHEN LOWER(c.name) LIKE $1 || '%' THEN 88 ELSE 58 END AS score,
                c.updated_at::text AS created_at,
                jsonb_build_object('id', c.id, 'slug', c.slug, 'ownerId', c.owner_id, 'name', c.name,
                  'description', c.description, 'avatarUrl', c.avatar_url, 'visibility', c.visibility,
                  'status', c.status, 'createdAt', c.created_at, 'updatedAt', c.updated_at,
                  'subscriberCount', (SELECT COUNT(*) FROM channel_subscriptions s WHERE s.channel_id = c.id AND s.state = 'active'),
                  'isSubscribed', EXISTS (SELECT 1 FROM channel_subscriptions own WHERE own.channel_id = c.id AND own.account_id = $2 AND own.state = 'active')) AS payload
         FROM broadcast_channels c
         WHERE c.status = 'active' AND c.visibility = 'public'
           AND LOWER(c.name || ' ' || c.slug || ' ' || COALESCE(c.description, '')) LIKE '%' || $1 || '%'
         ORDER BY score DESC, c.updated_at DESC, c.id
         LIMIT $3`,
      [query, callerId, limit]
    );
    return result.rows;
  }

  private async searchCommunities(callerId: string, query: string, limit: number): Promise<SearchRow[]> {
    const result = await this.pool.query<SearchRow>(
      `SELECT 'community'::text AS kind,
                CASE WHEN LOWER(c.name) LIKE $1 || '%' THEN 86 ELSE 56 END AS score,
                c.updated_at::text AS created_at,
                jsonb_build_object('id', c.id, 'slug', c.slug, 'ownerId', c.owner_id, 'name', c.name,
                  'description', c.description, 'avatarUrl', c.avatar_url, 'visibility', c.visibility,
                  'status', c.status, 'createdAt', c.created_at, 'updatedAt', c.updated_at,
                  'memberCount', (SELECT COUNT(*) FROM community_members m WHERE m.community_id = c.id AND m.state = 'active'),
                  'groupCount', (SELECT COUNT(*) FROM community_groups g WHERE g.community_id = c.id AND g.state = 'active'),
                  'isMember', EXISTS (SELECT 1 FROM community_members me WHERE me.community_id = c.id AND me.account_id = $2 AND me.state = 'active')) AS payload
         FROM communities c
         WHERE c.status = 'active' AND c.visibility = 'public'
           AND LOWER(c.name || ' ' || c.slug || ' ' || COALESCE(c.description, '')) LIKE '%' || $1 || '%'
         ORDER BY score DESC, c.updated_at DESC, c.id LIMIT $3`,
      [query, callerId, limit]
    );
    return result.rows;
  }

  private async searchMessages(callerId: string, query: string, limit: number): Promise<SearchRow[]> {
    const result = await this.pool.query<SearchRow>(
      `SELECT 'message'::text AS kind,
              CASE WHEN LOWER(m.content) LIKE $1 || '%' THEN 70 ELSE 45 END AS score,
              m.created_at::text AS created_at,
              jsonb_build_object(
                'message', jsonb_build_object(
                  'id', m.id, 'conversationId', m.conversation_id, 'senderId', m.sender_id,
                  'content', m.content, 'type', m.type, 'createdAt', m.created_at
                ),
                'conversation', jsonb_build_object(
                  'id', c.id, 'type', c.type, 'title', COALESCE(c.title, 'Conversation')
                )
              ) AS payload
       FROM messages m
       JOIN conversations c ON c.id = m.conversation_id AND c.status <> 'disbanded'
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = $2 AND cm.status = 'active'
       WHERE NOT COALESCE(m.is_deleted, false)
         AND NOT ($2 = ANY(COALESCE(m.deleted_for, ARRAY[]::uuid[])))
         AND to_tsvector('simple', m.content) @@ plainto_tsquery('simple', $1)
       ORDER BY score DESC, m.created_at DESC, m.id
       LIMIT $3`,
      [query, callerId, limit]
    );
    return result.rows;
  }

  private toResult(row: SearchRow): GlobalSearchResult {
    if (row.kind === 'user') return { kind: 'user', user: row.payload, score: Number(row.score) };
    if (row.kind === 'message') return { kind: 'message', message: row.payload.message, conversation: row.payload.conversation, score: Number(row.score) };
    if (row.kind === 'channel') return { kind: 'channel', channel: row.payload, score: Number(row.score) };
    if (row.kind === 'community') return { kind: 'community', community: row.payload, score: Number(row.score) };
    return { kind: row.kind, conversation: row.payload, score: Number(row.score) };
  }
}
