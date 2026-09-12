import { randomUUID } from 'node:crypto';
import { observabilityLogger } from '../../observability.ts';

export type JobState = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'RETRYING' | 'FAILED' | 'DEAD_LETTERED' | 'CANCELLED' | 'TIMED_OUT';
export type QueueHealthState = 'READY' | 'DEGRADED' | 'UNAVAILABLE' | 'DRAINING' | 'STOPPED';

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitterMs: number;
}

export interface QueueJob<TPayload extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  queueName: string;
  type: string;
  payload: TPayload;
  status: JobState;
  attempts: number;
  maxAttempts: number;
  timeoutMs: number;
  createdAt: string;
  updatedAt: string;
  scheduledAt?: string | null;
  idempotencyKey: string;
  errorClass?: string;
  errorMessage?: string;
  correlationId?: string;
  traceId?: string;
}

export interface QueueConfig {
  name: string;
  maxDepth: number;
  dedupeTtlMs: number;
  redisAvailable: boolean;
  maxConcurrency: number;
  stopped?: boolean;
}

export interface QueueHealth {
  state: QueueHealthState;
  queueName: string;
  queueDepth: number;
  activeJobs: number;
  deadLetterCount: number;
  retryBacklog: number;
  redisAvailable: boolean;
}

export interface QueueJobExecutionResult {
  id: string;
  state: JobState;
  job?: QueueJob;
  error?: string;
  classification?: string;
}

export interface WorkerOptions<TPayload extends Record<string, unknown> = Record<string, unknown>> {
  maxConcurrency: number;
  timeoutMs: number;
  handler: (job: QueueJob<TPayload>) => Promise<unknown>;
}

export function createRetryPolicy(input: Partial<RetryPolicy> = {}): RetryPolicy {
  return {
    maxAttempts: Math.max(1, input.maxAttempts ?? 4),
    baseDelayMs: Math.max(50, input.baseDelayMs ?? 200),
    maxDelayMs: Math.max(100, input.maxDelayMs ?? 1000),
    jitterMs: Math.max(0, input.jitterMs ?? 0),
  };
}

export function computeRetryDelay(attempt: number, policy: RetryPolicy = createRetryPolicy()): number {
  const exponential = Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** Math.max(0, attempt - 1));
  const jitter = policy.jitterMs > 0 ? Math.floor(Math.random() * policy.jitterMs) : 0;
  return Math.min(policy.maxDelayMs, exponential + jitter);
}

export function validateQueueJob<TPayload extends Record<string, unknown> = Record<string, unknown>>(job: Partial<QueueJob<TPayload>>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!job.queueName || !String(job.queueName).trim()) errors.push('queueName is required');
  if (!job.type || !String(job.type).trim()) errors.push('job type is required');
  if (!job.payload || typeof job.payload !== 'object' || Array.isArray(job.payload)) errors.push('payload must be a plain object');
  if (job.maxAttempts !== undefined && (Number(job.maxAttempts) < 1 || Number(job.maxAttempts) > 20)) errors.push('maxAttempts must be between 1 and 20');
  if (job.timeoutMs !== undefined && (Number(job.timeoutMs) <= 0 || Number(job.timeoutMs) > 600000)) errors.push('timeoutMs must be between 1 and 600000');
  if (job.idempotencyKey !== undefined && !String(job.idempotencyKey).trim()) errors.push('idempotencyKey cannot be empty');

  const payloadText = JSON.stringify(job.payload || {});
  if (payloadText.length > 32768) errors.push('payload exceeds the 32KB safety limit');
  if (typeof job.payload === 'object' && job.payload !== null && !Array.isArray(job.payload)) {
    const unsafe = JSON.stringify(job.payload).match(/(?:function\s*\(|\b(?:inlineCode|eval|exec|vm|child_process)\b|(?:javascript:|data:text\/javascript))/i);
    if (unsafe) errors.push('payload contains unsafe executable content');
  }
  if (/(redis(?:ql)?:\/\/|postgres(?:ql)?:\/\/)/i.test(payloadText)) errors.push('job payload cannot include connection strings');

  return { valid: errors.length === 0, errors };
}

export function createQueueJob<TPayload extends Record<string, unknown> = Record<string, unknown>>(input: {
  queueName: string;
  type: string;
  payload: TPayload;
  idempotencyKey?: string;
  maxAttempts?: number;
  timeoutMs?: number;
  scheduledAt?: string | null;
  correlationId?: string;
  traceId?: string;
}): QueueJob<TPayload> {
  const validation = validateQueueJob({ ...input, payload: input.payload, maxAttempts: input.maxAttempts, timeoutMs: input.timeoutMs, idempotencyKey: input.idempotencyKey });
  if (!validation.valid) throw new Error(validation.errors.join('; '));

  const now = new Date().toISOString();
  const id = input.idempotencyKey ? `job_${input.queueName}_${String(input.idempotencyKey).replace(/[^a-zA-Z0-9_-]+/g, '_')}_${randomUUID().slice(0, 8)}` : `job_${input.queueName}_${randomUUID()}`;

  return {
    id,
    queueName: input.queueName,
    type: input.type,
    payload: input.payload,
    status: 'QUEUED',
    attempts: 0,
    maxAttempts: Math.max(1, input.maxAttempts ?? 4),
    timeoutMs: Math.max(100, input.timeoutMs ?? 30000),
    createdAt: now,
    updatedAt: now,
    scheduledAt: input.scheduledAt ?? null,
    idempotencyKey: input.idempotencyKey || id,
    correlationId: input.correlationId || `corr_${randomUUID().slice(0, 12)}`,
    traceId: input.traceId || `trace_${randomUUID().slice(0, 12)}`,
  };
}

export function classifyRedisFailure(input: string | { message?: string; code?: string }): { code: string; severity: 'warning' | 'error'; message: string } {
  const details = typeof input === 'string' ? input : input.message || input.code || 'REDIS_FAILURE';
  const normalized = details.toLowerCase();
  if (normalized.includes('timeout')) return { code: 'REDIS_TIMEOUT', severity: 'error', message: 'Redis request timed out.' };
  if (normalized.includes('unavailable') || normalized.includes('refused') || normalized.includes('offline')) return { code: 'REDIS_UNAVAILABLE', severity: 'error', message: 'Redis is unavailable.' };
  return { code: 'QUEUE_UNAVAILABLE', severity: 'warning', message: 'Redis queue cannot accept work.' };
}

export function classifyDatabaseFailure(input: string | { message?: string; code?: string }): { code: string; severity: 'warning' | 'error'; message: string } {
  const details = typeof input === 'string' ? input : input.message || input.code || 'DATABASE_FAILURE';
  const normalized = details.toLowerCase();
  if (normalized.includes('timeout')) return { code: 'DATABASE_TIMEOUT', severity: 'error', message: 'Database query timed out.' };
  if (normalized.includes('unavailable') || normalized.includes('connection')) return { code: 'DATABASE_UNAVAILABLE', severity: 'error', message: 'Database is unavailable.' };
  return { code: 'DATABASE_FAILURE', severity: 'error', message: 'Database dependency failed.' };
}

export function redactSensitiveData(value: string): string {
  try {
    const parsed = JSON.parse(value);
    const scrub = (entry: unknown): unknown => {
      if (Array.isArray(entry)) return entry.map(scrub);
      if (entry && typeof entry === 'object') {
        return Object.fromEntries(
          Object.entries(entry as Record<string, unknown>).map(([key, child]) => {
            const lowerKey = key.toLowerCase();
            if (/password|passwd|pwd|secret|token|authorization|api[_-]?key|redisurl|redis_url|databaseurl|database_url|otp|cookie|session|private[_-]?key/i.test(lowerKey)) {
              return [key, '[REDACTED]'];
            }
            const sanitized = scrub(child);
            if (typeof child === 'string' && /(redis(?:ql)?:\/\/|postgres(?:ql)?:\/\/|secret|password|token|otp|authorization|pass@)/i.test(child)) {
              return [key, '[REDACTED]'];
            }
            return [key, sanitized];
          })
        );
      }
      if (typeof entry === 'string' && /(redis(?:ql)?:\/\/|postgres(?:ql)?:\/\/|secret|password|token|otp|authorization|pass@)/i.test(entry)) {
        return '[REDACTED]';
      }
      return entry;
    };
    return JSON.stringify(scrub(parsed));
  } catch {
    return value
      .replace(/(redis(?:ql)?:\/\/[^\s"']+)/gi, '[REDACTED]')
      .replace(/(postgres(?:ql)?:\/\/[^\s"']+)/gi, '[REDACTED]')
      .replace(/("|')?(password|passwd|pwd|secret|token|authorization|api[_-]?key|redisUrl|redis_url|databaseUrl|database_url|otp|cookie|session|privateKey|private_key)("|')?\s*[:=]\s*("|')?[^"'\s,}\]]+/gi, '$1$2$3: [REDACTED]')
      .replace(/(pass@[^\s"']+)/gi, '[REDACTED]');
  }
}

export function safeJobSummary(job: QueueJob): Record<string, unknown> {
  return {
    id: job.id,
    queueName: job.queueName,
    type: job.type,
    status: job.status,
    attempts: job.attempts,
    maxAttempts: job.maxAttempts,
    timeoutMs: job.timeoutMs,
    createdAt: job.createdAt,
    correlationId: job.correlationId,
  };
}

export class BackgroundJobQueue {
  private readonly jobs = new Map<string, QueueJob>();
  private readonly queueOrder: string[] = [];
  private readonly dedupeTtlMs: number;
  private readonly maxDepth: number;
  private readonly redisAvailable: boolean;
  private readonly dedupeKeys = new Map<string, string>();
  public state: QueueHealthState = 'READY';

  constructor(config: QueueConfig) {
    this.maxDepth = Math.max(1, config.maxDepth);
    this.dedupeTtlMs = Math.max(1000, config.dedupeTtlMs);
    this.redisAvailable = config.redisAvailable;
    this.state = config.stopped ? 'STOPPED' : (this.redisAvailable ? 'READY' : 'UNAVAILABLE');
  }

  enqueue<TPayload extends Record<string, unknown>>(job: QueueJob<TPayload>): QueueJob<TPayload> {
    const validation = validateQueueJob(job);
    if (!validation.valid) throw new Error(validation.errors.join('; '));
    if (this.state === 'STOPPED') throw new Error('QUEUE_STOPPED');
    if (!this.redisAvailable) {
      this.state = 'UNAVAILABLE';
      throw new Error('REDIS_UNAVAILABLE');
    }
    if (this.queueOrder.length >= this.maxDepth) throw new Error('QUEUE_DEPTH_LIMIT_EXCEEDED');

    const dedupeKey = `dedupe:${job.queueName}:${job.idempotencyKey}`;
    const existing = this.dedupeKeys.get(dedupeKey);
    if (existing) {
      const existingJob = this.jobs.get(existing);
      if (existingJob) return { ...existingJob } as QueueJob<TPayload>;
    }

    const queued = { ...job, status: 'QUEUED' as const, updatedAt: new Date().toISOString() };
    this.jobs.set(queued.id, queued);
    this.queueOrder.push(queued.id);
    this.dedupeKeys.set(dedupeKey, queued.id);
    setTimeout(() => this.dedupeKeys.delete(dedupeKey), this.dedupeTtlMs);

    observabilityLogger.log({ severity: 'INFO', operation: 'queue.enqueue', outcome: 'success', statusCode: 200, requestId: queued.idempotencyKey });
    return queued;
  }

  getJob(id: string): QueueJob | undefined {
    const job = this.jobs.get(id);
    return job ? { ...job, payload: { ...job.payload } } : undefined;
  }

  nextQueuedJob(): QueueJob | undefined {
    const nextId = this.queueOrder.find((id) => {
      const status = this.jobs.get(id)?.status;
      return status === 'QUEUED' || status === 'RETRYING';
    });
    if (!nextId) return undefined;
    return this.getJob(nextId);
  }

  markRunning(id: string): QueueJob | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const updated = { ...job, status: 'RUNNING' as const, updatedAt: new Date().toISOString() };
    this.jobs.set(id, updated);
    return updated;
  }

  markRetry(id: string, failureClass: string): QueueJob | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const updated = { ...job, attempts: job.attempts + 1, status: 'RETRYING' as const, errorClass: failureClass, updatedAt: new Date().toISOString() };
    this.jobs.set(id, updated);
    return updated;
  }

  markSuccess(id: string): QueueJob | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const updated = { ...job, status: 'SUCCEEDED' as const, updatedAt: new Date().toISOString() };
    this.jobs.set(id, updated);
    return updated;
  }

  markFailure(id: string, failureClass: string, errorMessage: string): QueueJob | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const updated = { ...job, status: 'FAILED' as const, errorClass: failureClass, errorMessage, updatedAt: new Date().toISOString() };
    this.jobs.set(id, updated);
    return updated;
  }

  markDeadLetter(id: string, failureClass: string): QueueJob | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const updated = { ...job, status: 'DEAD_LETTERED' as const, errorClass: failureClass, updatedAt: new Date().toISOString() };
    this.jobs.set(id, updated);
    return updated;
  }

  markTimedOut(id: string): QueueJob | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const updated = { ...job, status: 'TIMED_OUT' as const, errorClass: 'JOB_TIMEOUT', updatedAt: new Date().toISOString() };
    this.jobs.set(id, updated);
    return updated;
  }

  health(): QueueHealth {
    const activeJobs = [...this.jobs.values()].filter((job) => job.status === 'RUNNING').length;
    const deadLetterCount = [...this.jobs.values()].filter((job) => job.status === 'DEAD_LETTERED').length;
    const retryBacklog = [...this.jobs.values()].filter((job) => job.status === 'RETRYING').length;

    if (!this.redisAvailable) return { state: 'UNAVAILABLE', queueName: 'queue', queueDepth: this.queueOrder.length, activeJobs, deadLetterCount, retryBacklog, redisAvailable: false };
    if (this.state === 'STOPPED') return { state: 'STOPPED', queueName: 'queue', queueDepth: this.queueOrder.length, activeJobs, deadLetterCount, retryBacklog, redisAvailable: true };
    if (this.state === 'DRAINING') return { state: 'DRAINING', queueName: 'queue', queueDepth: this.queueOrder.length, activeJobs, deadLetterCount, retryBacklog, redisAvailable: true };
    return { state: 'READY', queueName: 'queue', queueDepth: this.queueOrder.length, activeJobs, deadLetterCount, retryBacklog, redisAvailable: true };
  }
}

export class BackgroundWorker<TPayload extends Record<string, unknown> = Record<string, unknown>> {
  private readonly queue: BackgroundJobQueue;
  private readonly timeoutMs: number;
  private readonly handler: (job: QueueJob<TPayload>) => Promise<unknown>;
  private readonly maxConcurrency: number;
  public state: 'IDLE' | 'RUNNING' | 'DRAINING' | 'STOPPED' = 'IDLE';
  private active = 0;

  constructor(queue: BackgroundJobQueue, options: WorkerOptions<TPayload>) {
    this.queue = queue;
    this.timeoutMs = options.timeoutMs;
    this.handler = options.handler;
    this.maxConcurrency = Math.max(1, options.maxConcurrency);
  }

  async start(): Promise<void> {
    this.state = 'RUNNING';
  }

  async shutdown(): Promise<void> {
    this.state = 'STOPPED';
  }

  private classifyFailure(message: string): 'JOB_RETRYABLE_FAILURE' | 'JOB_PERMANENT_FAILURE' {
    const normalized = message.toLowerCase();
    if (/(permanent|non[- ]retry|nonretry|fatal|validation|authorization|forbidden|invalid|malformed|bad request|bad_request)/i.test(normalized)) {
      return 'JOB_PERMANENT_FAILURE';
    }
    return 'JOB_RETRYABLE_FAILURE';
  }

  async runOnce(): Promise<QueueJobExecutionResult> {
    const next = this.queue.nextQueuedJob();
    if (!next) return { id: '', state: 'QUEUED' };
    if (this.active >= this.maxConcurrency) return { id: next.id, state: 'QUEUED' };

    this.active += 1;
    this.queue.markRunning(next.id);

    try {
      const timeoutWindow = Math.max(1, next.timeoutMs || this.timeoutMs || 30000);
      await Promise.race([
        this.handler(next as QueueJob<TPayload>),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('JOB_TIMEOUT')), timeoutWindow);
        }),
      ]);

      const updated = this.queue.markSuccess(next.id);
      this.state = 'IDLE';
      this.active = Math.max(0, this.active - 1);
      observabilityLogger.log({ severity: 'INFO', operation: 'queue.job.succeeded', outcome: 'success', statusCode: 200, requestId: next.idempotencyKey });
      return { id: next.id, state: 'SUCCEEDED', job: updated, classification: 'JOB_SUCCEEDED' };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isTimeout = /timeout/i.test(message);
      const failureClass = this.classifyFailure(message);

      if (isTimeout) {
        const updated = this.queue.markTimedOut(next.id);
        this.state = 'IDLE';
        this.active = Math.max(0, this.active - 1);
        return { id: next.id, state: 'TIMED_OUT', job: updated, classification: 'JOB_TIMEOUT', error: message };
      }

      const job = this.queue.getJob(next.id);
      if (!job) {
        this.state = 'IDLE';
        this.active = Math.max(0, this.active - 1);
        return { id: next.id, state: 'FAILED', classification: 'JOB_RETRYABLE_FAILURE', error: message };
      }

      if (failureClass === 'JOB_PERMANENT_FAILURE') {
        const updated = this.queue.markDeadLetter(next.id, failureClass);
        this.state = 'IDLE';
        this.active = Math.max(0, this.active - 1);
        observabilityLogger.log({ severity: 'ERROR', operation: 'queue.job.dead_lettered', outcome: 'failure', statusCode: 500, requestId: next.idempotencyKey, errorCategory: 'dependency', errorCode: failureClass });
        return { id: next.id, state: 'DEAD_LETTERED', job: updated, classification: failureClass, error: message };
      }

      if (job.attempts < job.maxAttempts) {
        const updated = this.queue.markRetry(next.id, failureClass);
        this.state = 'IDLE';
        this.active = Math.max(0, this.active - 1);
        observabilityLogger.log({ severity: 'WARN', operation: 'queue.job.retry', outcome: 'failure', statusCode: 429, requestId: next.idempotencyKey, errorCategory: 'dependency', errorCode: 'JOB_RETRYABLE_FAILURE' });
        return { id: next.id, state: updated?.status ?? 'RETRYING', job: updated, classification: 'JOB_RETRYABLE_FAILURE', error: message };
      }

      const updated = this.queue.markDeadLetter(next.id, failureClass);
      this.state = 'IDLE';
      this.active = Math.max(0, this.active - 1);
      observabilityLogger.log({ severity: 'ERROR', operation: 'queue.job.dead_lettered', outcome: 'failure', statusCode: 500, requestId: next.idempotencyKey, errorCategory: 'dependency', errorCode: 'JOB_PERMANENT_FAILURE' });
      return { id: next.id, state: 'DEAD_LETTERED', job: updated, classification: failureClass, error: message };
    }
  }

  async execute(job: QueueJob<TPayload>): Promise<QueueJobExecutionResult> {
    this.queue.enqueue(job);
    return this.runOnce();
  }
}
