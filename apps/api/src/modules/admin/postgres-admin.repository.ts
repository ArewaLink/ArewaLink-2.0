import { Pool } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import { AdminAuditEvent } from '../../../../../packages/shared-types/src/index.ts';
import { AdminRepository } from './admin.repository.ts';

export class PostgresAdminRepository implements AdminRepository {
  constructor(private pool: Pool = getDatabasePool()) {}
  async addAuditEvent(event: AdminAuditEvent) { await this.pool.query('INSERT INTO admin_audit_events (id,admin_id,admin_role,permission,action,target_type,target_id,outcome,reason,occurred_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [event.id,event.adminId,event.adminRole,event.permission,event.action,event.targetType || null,event.targetId || null,event.outcome,event.reason || null,event.occurredAt]); return event; }
  async listAuditEvents() { const result = await this.pool.query('SELECT * FROM admin_audit_events ORDER BY occurred_at DESC'); return result.rows.map(row => ({ id: row.id, adminId: row.admin_id, adminRole: row.admin_role, permission: row.permission, action: row.action, targetType: row.target_type || undefined, targetId: row.target_id || undefined, outcome: row.outcome, reason: row.reason || undefined, occurredAt: row.occurred_at.toISOString() })); }
}