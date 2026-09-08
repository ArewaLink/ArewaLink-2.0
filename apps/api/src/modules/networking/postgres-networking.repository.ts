import { ProfessionalConnection, NetworkingConnectionState } from '../../../../../packages/shared-types/src/index.ts';
import { NetworkingRepository } from './networking.repository.ts';
import { getDatabasePool } from '../database/database.provider.ts';

export class PostgresNetworkingRepository implements NetworkingRepository {
  private pool = getDatabasePool();

  async saveConnection(connection: ProfessionalConnection): Promise<ProfessionalConnection> {
    const existing = await this.getConnection(connection.id);
    if (existing) {
      const result = await this.pool.query(
        `UPDATE professional_connections
         SET state = $2, updated_at = $3, responded_at = $4
         WHERE id = $1
         RETURNING *`,
        [connection.id, connection.state, connection.updatedAt, connection.respondedAt || null]
      );
      return this.rowToConnection(result.rows[0]);
    } else {
      const result = await this.pool.query(
        `INSERT INTO professional_connections (id, requester_id, recipient_id, identity_type, state, created_at, updated_at, responded_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (requester_id, recipient_id, identity_type) DO UPDATE
         SET state = $5, updated_at = $7, responded_at = $8
         RETURNING *`,
        [connection.id, connection.requesterId, connection.recipientId, connection.identityType, connection.state, connection.createdAt, connection.updatedAt, connection.respondedAt || null]
      );
      return this.rowToConnection(result.rows[0]);
    }
  }

  async getConnection(id: string): Promise<ProfessionalConnection | undefined> {
    const result = await this.pool.query('SELECT * FROM professional_connections WHERE id = $1', [id]);
    return result.rows.length > 0 ? this.rowToConnection(result.rows[0]) : undefined;
  }

  async getConnectionBetween(requesterId: string, recipientId: string, identityType?: string): Promise<ProfessionalConnection | undefined> {
    let query = 'SELECT * FROM professional_connections WHERE requester_id = $1 AND recipient_id = $2';
    const params: any[] = [requesterId, recipientId];
    if (identityType) {
      query += ' AND identity_type = $3';
      params.push(identityType);
    }
    const result = await this.pool.query(query, params);
    return result.rows.length > 0 ? this.rowToConnection(result.rows[0]) : undefined;
  }

  async updateConnectionState(id: string, state: NetworkingConnectionState, respondedAt?: string): Promise<ProfessionalConnection | undefined> {
    const result = await this.pool.query(
      `UPDATE professional_connections
       SET state = $2, updated_at = $3, responded_at = COALESCE($4, responded_at)
       WHERE id = $1
       RETURNING *`,
      [id, state, new Date().toISOString(), respondedAt || null]
    );
    return result.rows.length > 0 ? this.rowToConnection(result.rows[0]) : undefined;
  }

  async deleteConnection(id: string): Promise<boolean> {
    const result = await this.pool.query('DELETE FROM professional_connections WHERE id = $1', [id]);
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async getIncomingRequests(recipientId: string, limit: number = 20, offset: number = 0): Promise<{ requests: ProfessionalConnection[]; total: number }> {
    const countResult = await this.pool.query(
      `SELECT COUNT(*) as count FROM professional_connections
       WHERE recipient_id = $1 AND (state = 'requested' OR state = 'pending')`,
      [recipientId]
    );
    const total = parseInt(countResult.rows[0].count, 10);

    const result = await this.pool.query(
      `SELECT * FROM professional_connections
       WHERE recipient_id = $1 AND (state = 'requested' OR state = 'pending')
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [recipientId, limit, offset]
    );
    return {
      requests: result.rows.map(row => this.rowToConnection(row)),
      total
    };
  }

  async getOutgoingRequests(requesterId: string, limit: number = 20, offset: number = 0): Promise<{ requests: ProfessionalConnection[]; total: number }> {
    const countResult = await this.pool.query(
      `SELECT COUNT(*) as count FROM professional_connections
       WHERE requester_id = $1 AND (state = 'requested' OR state = 'pending')`,
      [requesterId]
    );
    const total = parseInt(countResult.rows[0].count, 10);

    const result = await this.pool.query(
      `SELECT * FROM professional_connections
       WHERE requester_id = $1 AND (state = 'requested' OR state = 'pending')
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [requesterId, limit, offset]
    );
    return {
      requests: result.rows.map(row => this.rowToConnection(row)),
      total
    };
  }

  async getConnections(userId: string, limit: number = 20, offset: number = 0): Promise<{ connections: ProfessionalConnection[]; total: number }> {
    const countResult = await this.pool.query(
      `SELECT COUNT(*) as count FROM professional_connections
       WHERE (requester_id = $1 OR recipient_id = $1) AND state = 'connected'`,
      [userId]
    );
    const total = parseInt(countResult.rows[0].count, 10);

    const result = await this.pool.query(
      `SELECT * FROM professional_connections
       WHERE (requester_id = $1 OR recipient_id = $1) AND state = 'connected'
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return {
      connections: result.rows.map(row => this.rowToConnection(row)),
      total
    };
  }

  private rowToConnection(row: any): ProfessionalConnection {
    return {
      id: row.id,
      requesterId: row.requester_id,
      recipientId: row.recipient_id,
      identityType: row.identity_type,
      state: row.state,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      respondedAt: row.responded_at
    };
  }
}
