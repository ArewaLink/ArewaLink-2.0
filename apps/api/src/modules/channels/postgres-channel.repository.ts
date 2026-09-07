import { Pool } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import {
  BroadcastChannel,
  ChannelListQuery,
  ChannelPublicationQuery,
  CreateChannelDTO,
  PublishChannelDTO,
  UpdateChannelDTO,
} from '../../../../../packages/shared-types/src/index.ts';
import { ChannelRepository } from './channels.repository.ts';

export class PostgresChannelRepository implements ChannelRepository {
  constructor(private pool: Pool = getDatabasePool()) {}

  async create(ownerId: string, dto: CreateChannelDTO) {
    const result = await this.pool.query(
      `INSERT INTO broadcast_channels (slug, owner_id, name, description, avatar_url, visibility)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, slug, owner_id AS "ownerId", name, description, avatar_url AS "avatarUrl", visibility, status, created_at AS "createdAt", updated_at AS "updatedAt"`,
      [dto.slug.trim().toLowerCase(), ownerId, dto.name.trim(), dto.description?.trim() || null, dto.avatarUrl || null, dto.visibility || 'public']
    );
    return { success: true, channel: { ...result.rows[0], subscriberCount: 0, isSubscribed: false } as BroadcastChannel, statusCode: 201 };
  }

  async get(channelId: string, viewerId?: string) {
    const result = await this.pool.query(this.channelQuery('$2') + ' WHERE c.id = $1 AND c.status = \'active\'', [channelId, viewerId]);
    const row = result.rows[0];
    if (!row || (row.visibility === 'private' && row.ownerId !== viewerId)) return { success: false, error: 'Channel not found', statusCode: 404 };
    return { success: true, channel: row as BroadcastChannel, statusCode: 200 };
  }

  async list(viewerId: string, query: ChannelListQuery = {}) {
    const limit = Math.min(Math.max(1, query.limit || 20), 50);
    const offset = Math.max(0, query.offset || 0);
    const search = query.query?.trim().toLowerCase() || '';
    const result = await this.pool.query(
      this.channelQuery('$4') + ` WHERE c.status = 'active' AND c.visibility = 'public'
       AND ($1 = '' OR LOWER(c.name || ' ' || c.slug || ' ' || COALESCE(c.description, '')) LIKE '%' || $1 || '%')
       ORDER BY c.updated_at DESC, c.id LIMIT $2 OFFSET $3`,
      [search, limit, offset, viewerId]
    );
    const count = await this.pool.query(
      `SELECT COUNT(*)::int AS total FROM broadcast_channels c WHERE c.status = 'active' AND c.visibility = 'public'
       AND ($1 = '' OR LOWER(c.name || ' ' || c.slug || ' ' || COALESCE(c.description, '')) LIKE '%' || $1 || '%')`,
      [search]
    );
    const total = count.rows[0].total as number;
    return { success: true, channels: result.rows as BroadcastChannel[], total, limit, offset, hasMore: offset + limit < total };
  }

  async update(channelId: string, ownerId: string, dto: UpdateChannelDTO) {
    const result = await this.pool.query(
      `UPDATE broadcast_channels SET name = COALESCE($3, name), description = COALESCE($4, description), avatar_url = COALESCE($5, avatar_url), visibility = COALESCE($6, visibility), updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND owner_id = $2 AND status = 'active'
       RETURNING id, slug, owner_id AS "ownerId", name, description, avatar_url AS "avatarUrl", visibility, status, created_at AS "createdAt", updated_at AS "updatedAt"`,
      [channelId, ownerId, dto.name?.trim() || null, dto.description?.trim() || null, dto.avatarUrl || null, dto.visibility || null]
    );
    if (!result.rows[0]) return { success: false, error: 'Channel not found or unauthorized', statusCode: 403 };
    return { success: true, channel: { ...result.rows[0], subscriberCount: 0 } as BroadcastChannel, statusCode: 200 };
  }

  async subscribe(channelId: string, accountId: string) {
    const result = await this.pool.query(
      `INSERT INTO channel_subscriptions (channel_id, account_id, state)
       SELECT $1, $2, 'active' WHERE EXISTS (SELECT 1 FROM broadcast_channels WHERE id = $1 AND status = 'active' AND visibility = 'public')
       ON CONFLICT (channel_id, account_id) DO UPDATE SET state = 'active', updated_at = CURRENT_TIMESTAMP
       RETURNING channel_id AS "channelId", account_id AS "accountId", state, subscribed_at AS "subscribedAt", updated_at AS "updatedAt", last_read_publication_id AS "lastReadPublicationId"`,
      [channelId, accountId]
    );
    if (!result.rows[0]) return { success: false, error: 'Channel not found or not subscribable', statusCode: 403 };
    return { success: true, subscription: result.rows[0], statusCode: 200 };
  }

  async unsubscribe(channelId: string, accountId: string) {
    await this.pool.query(`UPDATE channel_subscriptions SET state = 'unsubscribed', updated_at = CURRENT_TIMESTAMP WHERE channel_id = $1 AND account_id = $2`, [channelId, accountId]);
    return { success: true, statusCode: 200 };
  }

  async getSubscription(channelId: string, accountId: string) {
    const result = await this.pool.query(`SELECT channel_id AS "channelId", account_id AS "accountId", state, subscribed_at AS "subscribedAt", updated_at AS "updatedAt", last_read_publication_id AS "lastReadPublicationId" FROM channel_subscriptions WHERE channel_id = $1 AND account_id = $2`, [channelId, accountId]);
    return result.rows[0];
  }

  async publish(channelId: string, publisherId: string, dto: PublishChannelDTO) {
    const result = await this.pool.query(
      `INSERT INTO channel_publications (channel_id, publisher_id, content, attachment_ids, client_publication_id)
       SELECT $1, $2, $3, $4::uuid[], $5 WHERE EXISTS (SELECT 1 FROM broadcast_channels WHERE id = $1 AND owner_id = $2 AND status = 'active')
       ON CONFLICT (channel_id, client_publication_id) DO UPDATE SET updated_at = channel_publications.updated_at
       RETURNING id, channel_id AS "channelId", publisher_id AS "publisherId", content, attachment_ids AS "attachmentIds", status, client_publication_id AS "clientPublicationId", published_at AS "publishedAt", updated_at AS "updatedAt"`,
      [channelId, publisherId, dto.content.trim(), dto.attachmentIds || [], dto.clientPublicationId || null]
    );
    if (!result.rows[0]) return { success: false, error: 'Channel not found or unauthorized', statusCode: 403 };
    return { success: true, publication: result.rows[0], statusCode: 201 };
  }

  async listPublications(channelId: string, viewerId: string, query: ChannelPublicationQuery = {}) {
    const subscription = await this.getSubscription(channelId, viewerId);
    const channel = await this.pool.query(`SELECT owner_id AS "ownerId", visibility, status FROM broadcast_channels WHERE id = $1`, [channelId]);
    const row = channel.rows[0];
    if (!row || row.status !== 'active' || (row.ownerId !== viewerId && subscription?.state !== 'active')) return { success: false, publications: [], hasMore: false, error: 'Active channel subscription required', statusCode: 403 };
    const limit = Math.min(Math.max(1, query.limit || 20), 50);
    const result = await this.pool.query(
      `SELECT id, channel_id AS "channelId", publisher_id AS "publisherId", content, attachment_ids AS "attachmentIds", status, client_publication_id AS "clientPublicationId", published_at AS "publishedAt", updated_at AS "updatedAt"
       FROM channel_publications WHERE channel_id = $1 AND status = 'published' ${query.after ? 'AND (published_at, id) < (SELECT published_at, id FROM channel_publications WHERE id = $2)' : ''}
       ORDER BY published_at DESC, id DESC LIMIT $${query.after ? 3 : 2}`,
      query.after ? [channelId, query.after, limit] : [channelId, limit]
    );
    return { success: true, publications: result.rows, hasMore: result.rows.length === limit, nextCursor: result.rows.at(-1)?.id, statusCode: 200 };
  }

  async markRead(channelId: string, accountId: string, publicationId?: string) {
    await this.pool.query(`UPDATE channel_subscriptions SET last_read_publication_id = $3, updated_at = CURRENT_TIMESTAMP WHERE channel_id = $1 AND account_id = $2 AND state = 'active'`, [channelId, accountId, publicationId || null]);
    return { success: true, statusCode: 200 };
  }

  private channelQuery(viewerParameter: string) {
    return `SELECT c.id, c.slug, c.owner_id AS "ownerId", c.name, c.description, c.avatar_url AS "avatarUrl", c.visibility, c.status, c.created_at AS "createdAt", c.updated_at AS "updatedAt", (SELECT COUNT(*)::int FROM channel_subscriptions s WHERE s.channel_id = c.id AND s.state = 'active') AS "subscriberCount", EXISTS (SELECT 1 FROM channel_subscriptions s2 WHERE s2.channel_id = c.id AND s2.account_id = ${viewerParameter} AND s2.state = 'active') AS "isSubscribed" FROM broadcast_channels c`;
  }
}
