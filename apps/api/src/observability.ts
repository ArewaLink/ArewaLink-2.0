import { randomUUID } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
export type ErrorCategory = 'validation' | 'authentication' | 'authorization' | 'not-found' | 'conflict' | 'rate-limit' | 'dependency' | 'database' | 'network' | 'internal';

export interface TraceContext {
  traceId: string;
  spanId: string;
}

export interface SafeLogRecord {
  timestamp: string;
  severity: LogLevel;
  service: string;
  environment: string;
  operation: string;
  requestId?: string;
  traceId?: string;
  spanId?: string;
  durationMs?: number;
  statusCode?: number;
  outcome?: 'success' | 'failure';
  errorCategory?: ErrorCategory;
  errorCode?: string;
}

export interface SpanRecord extends TraceContext {
  operation: string;
  component: string;
  startedAt: string;
  durationMs?: number;
  status: 'active' | 'ok' | 'error';
}

const levels: Record<LogLevel, number> = { DEBUG: 10, INFO: 20, WARN: 30, ERROR: 40 };
const validId = /^[A-Za-z0-9._:-]{1,128}$/;

function configuredLevel(): LogLevel {
  const value = process.env.OBSERVABILITY_LOG_LEVEL?.toUpperCase();
  return value && value in levels ? value as LogLevel : process.env.NODE_ENV === 'production' ? 'INFO' : 'DEBUG';
}

export function safeCorrelationId(value: unknown): string | undefined {
  return typeof value === 'string' && validId.test(value) ? value : undefined;
}

export function createTraceContext(traceparent?: string): TraceContext {
  const incoming = typeof traceparent === 'string' ? traceparent.match(/^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i) : null;
  return { traceId: incoming?.[1] || randomUUID().replaceAll('-', '').padEnd(32, '0'), spanId: incoming?.[2] || randomUUID().replaceAll('-', '').slice(0, 16) };
}

export function classifyError(statusCode: number, code?: string): ErrorCategory {
  if (statusCode === 400) return 'validation';
  if (statusCode === 401) return 'authentication';
  if (statusCode === 403) return 'authorization';
  if (statusCode === 404) return 'not-found';
  if (statusCode === 409) return 'conflict';
  if (statusCode === 429) return 'rate-limit';
  if (statusCode >= 500 && /database|db/i.test(code || '')) return 'database';
  if (statusCode >= 500) return 'dependency';
  return 'internal';
}

export class StructuredLogger {
  private records: SafeLogRecord[] = [];
  log(record: Omit<SafeLogRecord, 'timestamp' | 'service' | 'environment'>): void {
    const complete: SafeLogRecord = { timestamp: new Date().toISOString(), service: 'arewalink-api', environment: process.env.NODE_ENV || 'development', ...record };
    this.records.push(complete);
    if (this.records.length > 1000) this.records.shift();
    if (levels[complete.severity] >= levels[configuredLevel()]) process.stdout.write(`${JSON.stringify(complete)}\n`);
  }
  snapshot(): SafeLogRecord[] { return this.records.map((record) => ({ ...record })); }
}

export class MetricsRegistry {
  private counters = new Map<string, number>();
  private durations = new Map<string, number[]>();
  increment(name: 'http_requests_total' | 'http_errors_total' | 'dependency_failures_total', labels: { method: string; route: string; statusClass: string }): void {
    const key = `${name}:${labels.method}:${labels.route}:${labels.statusClass}`;
    this.counters.set(key, (this.counters.get(key) || 0) + 1);
  }
  observeHttpDuration(method: string, route: string, durationMs: number): void {
    const key = `${method}:${route}`;
    const values = this.durations.get(key) || [];
    values.push(durationMs);
    if (values.length > 1000) values.shift();
    this.durations.set(key, values);
  }
  snapshot() { return { counters: Object.fromEntries(this.counters), durations: Object.fromEntries([...this.durations].map(([key, values]) => [key, { count: values.length, averageMs: values.reduce((sum, value) => sum + value, 0) / values.length }] )) }; }
}

export class Tracer {
  startSpan(operation: string, component: string, context: TraceContext): SpanRecord { return { ...context, operation, component, startedAt: new Date().toISOString(), status: 'active' }; }
  endSpan(span: SpanRecord, status: 'ok' | 'error' = 'ok'): SpanRecord { return { ...span, status, durationMs: Math.max(0, Date.now() - Date.parse(span.startedAt)) }; }
}

export const observabilityLogger = new StructuredLogger();
export const observabilityMetrics = new MetricsRegistry();
export const observabilityTracer = new Tracer();

export function observabilityMiddleware(req: Request, res: Response, next: NextFunction): void {
  const requestId = safeCorrelationId(req.header('x-request-id')) || `req_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
  const trace = createTraceContext(req.header('traceparent'));
  const operation = `${req.method} ${req.path.replace(/\/[0-9a-f-]{8,}/gi, '/:id')}`;
  const startedAt = Date.now();
  const span = observabilityTracer.startSpan(operation, 'http-server', trace);
  res.setHeader('x-request-id', requestId);
  res.setHeader('traceparent', `00-${trace.traceId}-${trace.spanId}-01`);
  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    const statusCode = res.statusCode;
    const outcome = statusCode >= 400 ? 'failure' : 'success';
    observabilityMetrics.increment('http_requests_total', { method: req.method, route: operation.split(' ')[1], statusClass: `${Math.floor(statusCode / 100)}xx` });
    if (statusCode >= 400) observabilityMetrics.increment('http_errors_total', { method: req.method, route: operation.split(' ')[1], statusClass: `${Math.floor(statusCode / 100)}xx` });
    observabilityMetrics.observeHttpDuration(req.method, operation.split(' ')[1], durationMs);
    observabilityTracer.endSpan(span, outcome === 'success' ? 'ok' : 'error');
    observabilityLogger.log({ severity: statusCode >= 500 ? 'ERROR' : statusCode >= 400 ? 'WARN' : 'INFO', operation, requestId, traceId: trace.traceId, spanId: trace.spanId, durationMs, statusCode, outcome, ...(statusCode >= 400 ? { errorCategory: classifyError(statusCode) } : {}) });
  });
  next();
}
