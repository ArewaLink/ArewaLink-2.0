import { AdminAuditEvent } from '../../../../../packages/shared-types/src/index.ts';

export interface AdminRepository {
  addAuditEvent(event: AdminAuditEvent): Promise<AdminAuditEvent>;
  listAuditEvents(): Promise<AdminAuditEvent[]>;
}

export class InMemoryAdminRepository implements AdminRepository {
  private events: AdminAuditEvent[] = [];
  async addAuditEvent(event: AdminAuditEvent) { this.events.push(structuredClone(event)); return structuredClone(event); }
  async listAuditEvents() { return this.events.map(event => structuredClone(event)); }
}