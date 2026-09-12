export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export interface OfflineOperation {
  id: string;
  path: string;
  method: string;
  body?: string;
  createdAt: number;
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 3,
  baseDelayMs: 250,
  maxDelayMs: 2000,
};

const SAFE_OFFLINE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const SENSITIVE_PATH_SEGMENTS = ['/auth/', '/communications/', '/payments/', '/fraud/', '/notification-preferences', '/devices/'];

export class BoundedMemoryCache {
  private entries = new Map<string, CacheEntry<unknown>>();

  get<T>(key: string, now = Date.now()): T | undefined {
    const entry = this.entries.get(key) as CacheEntry<T> | undefined;
    if (!entry) return undefined;
    if (entry.expiresAt <= now) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set<T>(key: string, value: T, ttlMs: number, now = Date.now()): void {
    if (ttlMs <= 0) return;
    this.entries.set(key, { value, expiresAt: now + ttlMs });
  }

  invalidate(prefix?: string): void {
    if (!prefix) {
      this.entries.clear();
      return;
    }
    for (const key of this.entries.keys()) if (key.startsWith(prefix)) this.entries.delete(key);
  }

  size(): number { return this.entries.size; }
}

export function isSafeOfflineOperation(path: string, method: string): boolean {
  const normalizedPath = path.toLowerCase();
  const normalizedMethod = method.toUpperCase();
  return SAFE_OFFLINE_METHODS.has(normalizedMethod) && !SENSITIVE_PATH_SEGMENTS.some((segment) => normalizedPath.includes(segment));
}

export class OfflineOperationQueue {
  private operations: OfflineOperation[] = [];

  enqueue(operation: Omit<OfflineOperation, 'id' | 'createdAt'>): OfflineOperation {
    if (!isSafeOfflineOperation(operation.path, operation.method)) throw new Error('OFFLINE_OPERATION_NOT_ALLOWED');
    const existing = this.operations.find((item) => item.path === operation.path && item.method === operation.method && item.body === operation.body);
    if (existing) return { ...existing };
    const queued = { ...operation, id: `offline_${Date.now()}_${this.operations.length}`, createdAt: Date.now() };
    this.operations.push(queued);
    return { ...queued };
  }

  list(): OfflineOperation[] { return this.operations.map((operation) => ({ ...operation })); }
  remove(id: string): void { this.operations = this.operations.filter((operation) => operation.id !== id); }
  clear(): void { this.operations = []; }
}

export function cacheKey(path: string, authHeader?: string): string {
  const accountScope = authHeader ? `account:${authHeader.slice(-24)}` : 'public';
  return `${accountScope}:${path}`;
}

export function retryDelay(attempt: number, policy: RetryPolicy = DEFAULT_RETRY_POLICY): number {
  return Math.min(policy.maxDelayMs, policy.baseDelayMs * (2 ** Math.max(0, attempt - 1)));
}
