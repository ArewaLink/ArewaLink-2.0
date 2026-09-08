import { ProfessionalConnection, NetworkingConnectionState, DiscoveryFilters, NetworkingProfileSummary, PaginatedNetworkingResult } from '../../../../../packages/shared-types/src/index.ts';

export interface NetworkingRepository {
  saveConnection(connection: ProfessionalConnection): Promise<ProfessionalConnection>;
  getConnection(id: string): Promise<ProfessionalConnection | undefined>;
  getConnectionBetween(requesterId: string, recipientId: string, identityType?: string): Promise<ProfessionalConnection | undefined>;
  updateConnectionState(id: string, state: NetworkingConnectionState, respondedAt?: string): Promise<ProfessionalConnection | undefined>;
  deleteConnection(id: string): Promise<boolean>;
  getIncomingRequests(recipientId: string, limit?: number, offset?: number): Promise<{ requests: ProfessionalConnection[]; total: number }>;
  getOutgoingRequests(requesterId: string, limit?: number, offset?: number): Promise<{ requests: ProfessionalConnection[]; total: number }>;
  getConnections(userId: string, limit?: number, offset?: number): Promise<{ connections: ProfessionalConnection[]; total: number }>;
}

export class InMemoryNetworkingRepository implements NetworkingRepository {
  private connections = new Map<string, ProfessionalConnection>();
  private counterMap = new Map<string, number>();

  async saveConnection(connection: ProfessionalConnection): Promise<ProfessionalConnection> {
    this.connections.set(connection.id, structuredClone(connection));
    return structuredClone(connection);
  }

  async getConnection(id: string): Promise<ProfessionalConnection | undefined> {
    const conn = this.connections.get(id);
    return conn ? structuredClone(conn) : undefined;
  }

  async getConnectionBetween(requesterId: string, recipientId: string, identityType?: string): Promise<ProfessionalConnection | undefined> {
    for (const conn of this.connections.values()) {
      if (conn.requesterId === requesterId && conn.recipientId === recipientId) {
        if (!identityType || conn.identityType === identityType) {
          return structuredClone(conn);
        }
      }
    }
    return undefined;
  }

  async updateConnectionState(id: string, state: NetworkingConnectionState, respondedAt?: string): Promise<ProfessionalConnection | undefined> {
    const conn = this.connections.get(id);
    if (!conn) return undefined;
    const updated = { ...conn, state, respondedAt: respondedAt || conn.respondedAt, updatedAt: new Date().toISOString() };
    this.connections.set(id, structuredClone(updated));
    return structuredClone(updated);
  }

  async deleteConnection(id: string): Promise<boolean> {
    return this.connections.delete(id);
  }

  async getIncomingRequests(recipientId: string, limit: number = 20, offset: number = 0): Promise<{ requests: ProfessionalConnection[]; total: number }> {
    const all = Array.from(this.connections.values())
      .filter(conn => conn.recipientId === recipientId && (conn.state === 'requested' || conn.state === 'pending'))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return {
      requests: all.slice(offset, offset + limit).map(c => structuredClone(c)),
      total: all.length
    };
  }

  async getOutgoingRequests(requesterId: string, limit: number = 20, offset: number = 0): Promise<{ requests: ProfessionalConnection[]; total: number }> {
    const all = Array.from(this.connections.values())
      .filter(conn => conn.requesterId === requesterId && (conn.state === 'requested' || conn.state === 'pending'))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return {
      requests: all.slice(offset, offset + limit).map(c => structuredClone(c)),
      total: all.length
    };
  }

  async getConnections(userId: string, limit: number = 20, offset: number = 0): Promise<{ connections: ProfessionalConnection[]; total: number }> {
    const all = Array.from(this.connections.values())
      .filter(conn => (conn.requesterId === userId || conn.recipientId === userId) && conn.state === 'connected')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return {
      connections: all.slice(offset, offset + limit).map(c => structuredClone(c)),
      total: all.length
    };
  }
}
