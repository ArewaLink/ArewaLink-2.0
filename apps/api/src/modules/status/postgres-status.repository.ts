import { randomUUID } from 'node:crypto';
import { PoolClient } from 'pg';
import {
  CreateStatusDTO,
  Status,
  StatusLifecycle,
  StatusType,
  StatusVisibility,
} from '../../../../../packages/shared-types/src/index.ts';
import { getDatabasePool } from '../database/database.provider.ts';

export interface StatusRepository {
  createStatus(ownerId: string, dto: CreateStatusDTO): Promise<Status>;
  getStatusById(statusId: string, viewerId: string): Promise<Status | null>;
  recordStatusView(statusId: string, viewerId: string): Promise<{ isNewView: boolean; viewsCount: number }>;
}

export class PostgresStatusRepository implements StatusRepository {
  async createStatus(ownerId: string, dto: CreateStatusDTO): Promise<Status> {
    const pool = getDatabasePool();
    const client = await pool.connect();
    const statusId = randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const visibility = dto.visibility || StatusVisibility.MY_CONNECTIONS;
    let includes = Array.from(new Set(dto.allowedUserIds || []));
    const excludes = Array.from(new Set(dto.excludedUserIds || []));

    try {
      await client.query('BEGIN');
      const owner = await client.query('SELECT id FROM accounts WHERE id = $1 AND status = \'active\'', [ownerId]);
      if (!owner.rows[0]) throw new Error('Owner account is not active');
      if (visibility === StatusVisibility.MY_CONNECTIONS) {
        const contacts = await client.query(`
          SELECT CASE WHEN requester_id = $1 THEN addressee_id ELSE requester_id END AS id
          FROM relationships
          WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)
        `, [ownerId]);
        includes = contacts.rows.map((row) => row.id as string);
      }
      const audienceIds = [...new Set([...includes, ...excludes])];
      if (audienceIds.some((accountId) => accountId === ownerId)) throw new Error('Status audience cannot include the owner');
      const activeAccounts = await client.query('SELECT id FROM accounts WHERE id = ANY($1::uuid[]) AND status = \'active\'', [audienceIds]);
      if (activeAccounts.rowCount !== audienceIds.length) throw new Error('Status audience contains an inactive or unknown account');
      const restricted = await client.query(`
        SELECT 1 FROM user_blocks
        WHERE (blocker_id = $1 AND blocked_id = ANY($2::uuid[]))
           OR (blocked_id = $1 AND blocker_id = ANY($2::uuid[]))
        LIMIT 1
      `, [ownerId, audienceIds]);
      if (restricted.rowCount) throw new Error('Status audience contains a blocked account');
      if (visibility === StatusVisibility.CUSTOM) {
        if (!includes.length) throw new Error('Custom status audience must include at least one account');
        const accepted = await client.query(`
          SELECT COUNT(*)::int AS count
          FROM relationships
          WHERE status = 'accepted'
            AND ((requester_id = $1 AND addressee_id = ANY($2::uuid[]))
              OR (addressee_id = $1 AND requester_id = ANY($2::uuid[])))
        `, [ownerId, includes]);
        if (Number(accepted.rows[0].count) !== includes.length) throw new Error('Custom status audience requires accepted contacts');
      }

      const statusResult = await client.query(`
        INSERT INTO statuses (
          id, owner_id, content_type, text_content, attachment_id, lifecycle,
          visibility, allowed_user_ids, excluded_user_ids, audience_snapshot_at,
          created_at, published_at, expires_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::uuid[], $9::uuid[], $10, $10, $10, $11, $10)
        RETURNING id, owner_id AS "userId", content_type AS type, text_content AS content,
          visibility, lifecycle, allowed_user_ids AS "allowedUserIds",
          excluded_user_ids AS "excludedUserIds", audience_snapshot_at AS "audienceSnapshotAt",
          created_at AS "createdAt", published_at AS "publishedAt", expires_at AS "expiresAt",
          deleted_at AS "deletedAt", updated_at AS "updatedAt"
      `, [statusId, ownerId, dto.type, dto.content?.trim() || null, dto.mediaId || null, StatusLifecycle.ACTIVE, visibility, includes, excludes, now, expiresAt]);

      const audience = [...includes.map((accountId) => [accountId, 'include']), ...excludes.map((accountId) => [accountId, 'exclude'])];
      for (const [accountId, entryType] of audience) {
        await client.query(`
          INSERT INTO status_audience_entries(status_id, account_id, entry_type)
          VALUES ($1, $2, $3)
          ON CONFLICT (status_id, account_id, entry_type) DO NOTHING
        `, [statusId, accountId, entryType]);
      }
      await client.query('COMMIT');
      return this.decorate(statusResult.rows[0], 0, 0);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getStatusById(statusId: string, viewerId: string): Promise<Status | null> {
    const result = await getDatabasePool().query(`
      SELECT s.id, s.owner_id AS "userId", s.content_type AS type, s.text_content AS content,
        s.visibility, s.lifecycle, s.allowed_user_ids AS "allowedUserIds",
        s.excluded_user_ids AS "excludedUserIds", s.audience_snapshot_at AS "audienceSnapshotAt",
        s.created_at AS "createdAt", s.published_at AS "publishedAt", s.expires_at AS "expiresAt",
        s.deleted_at AS "deletedAt", s.updated_at AS "updatedAt",
        (SELECT COUNT(*)::int FROM status_views v WHERE v.status_id = s.id) AS "viewsCount",
        (SELECT COUNT(*)::int FROM status_reactions r WHERE r.status_id = s.id) AS "reactionsCount"
      FROM statuses s
      WHERE s.id = $1
        AND s.lifecycle = 'active'
        AND s.deleted_at IS NULL
        AND s.expires_at > CURRENT_TIMESTAMP
        AND (
          s.owner_id = $2
          OR (
            NOT EXISTS (
              SELECT 1 FROM user_blocks b
              WHERE (b.blocker_id = s.owner_id AND b.blocked_id = $2)
                 OR (b.blocker_id = $2 AND b.blocked_id = s.owner_id)
            )
            AND NOT EXISTS (
              SELECT 1 FROM status_audience_entries e
              WHERE e.status_id = s.id AND e.entry_type = 'exclude' AND e.account_id = $2
            )
            AND (
              s.visibility = 'everyone'
              OR EXISTS (
                SELECT 1 FROM status_audience_entries e
                WHERE e.status_id = s.id AND e.entry_type = 'include' AND e.account_id = $2
              )
              OR (
                s.visibility = 'my_connections'
                AND EXISTS (
                  SELECT 1 FROM relationships rel
                  WHERE rel.status = 'accepted'
                    AND ((rel.requester_id = s.owner_id AND rel.addressee_id = $2)
                      OR (rel.requester_id = $2 AND rel.addressee_id = s.owner_id))
                )
              )
            )
          )
        )
    `, [statusId, viewerId]);
    const row = result.rows[0];
    if (!row) return null;
    return this.decorate(row, Number(row.viewsCount), Number(row.reactionsCount), row.userId !== viewerId);
  }

  async recordStatusView(statusId: string, viewerId: string): Promise<{ isNewView: boolean; viewsCount: number }> {
    const client = await getDatabasePool().connect();
    try {
      await client.query('BEGIN');
      const authorized = await this.getAuthorizedStatusForClient(client, statusId, viewerId);
      if (!authorized) throw new Error('Status not found or viewer is not authorized');
      const inserted = await client.query(`
        INSERT INTO status_views(status_id, viewer_id)
        VALUES ($1, $2)
        ON CONFLICT (status_id, viewer_id) DO NOTHING
        RETURNING id
      `, [statusId, viewerId]);
      const count = await client.query('SELECT COUNT(*)::int AS count FROM status_views WHERE status_id = $1', [statusId]);
      await client.query('COMMIT');
      return { isNewView: inserted.rowCount === 1, viewsCount: Number(count.rows[0].count) };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async getAuthorizedStatusForClient(client: PoolClient, statusId: string, viewerId: string) {
    const result = await client.query(`
      SELECT s.id
      FROM statuses s
      WHERE s.id = $1 AND s.lifecycle = 'active' AND s.deleted_at IS NULL AND s.expires_at > CURRENT_TIMESTAMP
        AND (
          s.owner_id = $2
          OR (
            NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = s.owner_id AND b.blocked_id = $2) OR (b.blocker_id = $2 AND b.blocked_id = s.owner_id))
            AND NOT EXISTS (SELECT 1 FROM status_audience_entries e WHERE e.status_id = s.id AND e.entry_type = 'exclude' AND e.account_id = $2)
            AND (s.visibility = 'everyone' OR EXISTS (SELECT 1 FROM status_audience_entries e WHERE e.status_id = s.id AND e.entry_type = 'include' AND e.account_id = $2) OR (s.visibility = 'my_connections' AND EXISTS (SELECT 1 FROM relationships rel WHERE rel.status = 'accepted' AND ((rel.requester_id = s.owner_id AND rel.addressee_id = $2) OR (rel.requester_id = $2 AND rel.addressee_id = s.owner_id)))))
          )
        )
    `, [statusId, viewerId]);
    return result.rows[0];
  }

  private decorate(row: any, viewsCount: number, reactionsCount: number, hideAudience = false): Status {
    const status: Status = {
      id: row.id,
      userId: row.userId,
      type: row.type as StatusType,
      content: row.content || undefined,
      visibility: row.visibility as StatusVisibility,
      lifecycle: row.lifecycle as StatusLifecycle,
      allowedUserIds: row.allowedUserIds || undefined,
      excludedUserIds: row.excludedUserIds || undefined,
      audienceSnapshotAt: row.audienceSnapshotAt ? new Date(row.audienceSnapshotAt).toISOString() : undefined,
      expiresAt: new Date(row.expiresAt).toISOString(),
      publishedAt: row.publishedAt ? new Date(row.publishedAt).toISOString() : undefined,
      deletedAt: row.deletedAt ? new Date(row.deletedAt).toISOString() : undefined,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
      isExpired: new Date(row.expiresAt).getTime() <= Date.now(),
      viewsCount,
      reactionsCount,
    };
    if (hideAudience) {
      delete status.allowedUserIds;
      delete status.excludedUserIds;
    }
    return status;
  }
}
