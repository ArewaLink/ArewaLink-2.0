import { pathToFileURL } from 'node:url';
import { classifyError, MetricsRegistry, StructuredLogger, Tracer, createTraceContext, safeCorrelationId } from '../../apps/api/src/observability.ts';
import { createClientCorrelation, safeClientError } from '../../src/lib/observability.ts';
import { translate } from '../../src/localization.ts';

export async function testStep56Observability(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 56: Observability, Logging, Metrics & Distributed Tracing';
  try {
    const logger = new StructuredLogger();
    logger.log({ severity: 'INFO', operation: 'test.request', requestId: 'req_test', traceId: 'trace_test', outcome: 'success', statusCode: 200 });
    const record = logger.snapshot()[0];
    if (!record.timestamp || record.service !== 'arewalink-api' || record.environment === undefined || record.operation !== 'test.request') throw new Error('Structured log shape failed');
    if (JSON.stringify(record).match(/password|secret|token|authorization|card|cvv/i)) throw new Error('Sensitive data appeared in structured log');

    const filtered = new StructuredLogger();
    filtered.log({ severity: 'DEBUG', operation: 'debug.operation', outcome: 'success' });
    if (filtered.snapshot().length !== 1) throw new Error('Deterministic logger record storage failed');

    if (!safeCorrelationId('req-safe_123') || safeCorrelationId('bad id with spaces') !== undefined) throw new Error('Correlation ID validation failed');
    const trace = createTraceContext('00-0123456789abcdef0123456789abcdef-0123456789abcdef-01');
    if (trace.traceId !== '0123456789abcdef0123456789abcdef' || trace.spanId !== '0123456789abcdef') throw new Error('Traceparent parsing failed');
    const generatedTrace = createTraceContext();
    if (generatedTrace.traceId.length !== 32 || generatedTrace.spanId.length !== 16) throw new Error('Generated trace context shape failed');

    const tracer = new Tracer();
    const span = tracer.startSpan('test.operation', 'unit-test', generatedTrace);
    const ended = tracer.endSpan(span, 'ok');
    if (ended.status !== 'ok' || ended.durationMs === undefined || ended.operation !== 'test.operation') throw new Error('Span lifecycle failed');

    const metrics = new MetricsRegistry();
    metrics.increment('http_requests_total', { method: 'GET', route: '/health', statusClass: '2xx' });
    metrics.increment('http_requests_total', { method: 'GET', route: '/health', statusClass: '2xx' });
    metrics.observeHttpDuration('GET', '/health', 10);
    metrics.observeHttpDuration('GET', '/health', 20);
    const metricsSnapshot = metrics.snapshot();
    if (metricsSnapshot.counters['http_requests_total:GET:/health:2xx'] !== 2 || metricsSnapshot.durations['GET:/health'].count !== 2) throw new Error('Metrics counter/timing failed');
    if (JSON.stringify(metricsSnapshot).includes('user-id')) throw new Error('Unbounded user metric label leaked');

    if (classifyError(401) !== 'authentication' || classifyError(403) !== 'authorization' || classifyError(429) !== 'rate-limit' || classifyError(500, 'database_timeout') !== 'database') throw new Error('Error classification failed');
    const clientCorrelation = createClientCorrelation();
    if (!clientCorrelation.requestId.startsWith('req_') || clientCorrelation.traceId.length !== 32) throw new Error('Client correlation failed');
    if (safeClientError(new TypeError('network')).category !== 'network') throw new Error('Client network error classification failed');
    if (translate('settings.language.title', 'ha') !== 'Harshe') throw new Error('Step 53 localization compatibility failed');
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep56Observability();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
