import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  BackgroundJobQueue,
  BackgroundWorker,
  classifyDatabaseFailure,
  classifyRedisFailure,
  computeRetryDelay,
  createQueueJob,
  createRetryPolicy,
  redactSensitiveData,
  validateQueueJob,
} from '../../apps/api/src/modules/queues/redis-job-queue.ts';

export async function testStep58RedisQueuesWorkers(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 58: Redis, Queues, Workers & Background Job Reliability';

  try {
    const retryPolicy = createRetryPolicy({ maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 800, jitterMs: 20 });
    if (computeRetryDelay(1, retryPolicy) < 100 || computeRetryDelay(1, retryPolicy) > 120) throw new Error('Retry backoff did not match the base delay');
    if (computeRetryDelay(2, retryPolicy) < 200 || computeRetryDelay(2, retryPolicy) > 220) throw new Error('Retry backoff did not double correctly');
    if (computeRetryDelay(5, retryPolicy) !== 800) throw new Error('Retry cap enforcement failed');

    const queue = new BackgroundJobQueue({ name: 'notifications', maxDepth: 4, dedupeTtlMs: 60000, redisAvailable: true, maxConcurrency: 2 });
    const jobA = createQueueJob({ queueName: 'notifications', type: 'send-email', payload: { email: 'ops@example.com', otp: '123456' }, idempotencyKey: 'email:123' });
    const first = queue.enqueue(jobA);
    const duplicate = queue.enqueue({ ...jobA, payload: { ...jobA.payload, otp: '654321' } });
    if (first.id !== duplicate.id) throw new Error('Duplicate job protection failed');

    const unsafePayload = { inlineCode: 'alert(1)' };
    const validation = validateQueueJob({ queueName: 'notifications', type: 'send-email', payload: unsafePayload, idempotencyKey: 'email:invalid' });
    if (validation.valid) throw new Error('Unsafe payload validation failed');

    const normalWorker = new BackgroundWorker(queue, {
      maxConcurrency: 1,
      timeoutMs: 100,
      handler: async () => ({ ok: true }),
    });

    await normalWorker.start();
    const executed = await normalWorker.runOnce();
    if (!executed || executed.state !== 'SUCCEEDED') throw new Error('Worker execution lifecycle failed');
    await normalWorker.shutdown();

    const retryingQueue = new BackgroundJobQueue({ name: 'retries', maxDepth: 2, dedupeTtlMs: 60000, redisAvailable: true, maxConcurrency: 1 });
    const retryJob = createQueueJob({ queueName: 'retries', type: 'analytics', payload: { userId: 'u-1' }, idempotencyKey: 'retry:1' });
    const retryWorker = new BackgroundWorker(retryingQueue, {
      maxConcurrency: 1,
      timeoutMs: 10,
      handler: async () => {
        throw new Error('Transient dependency failure');
      },
    });
    await retryWorker.start();
    const retrying = await retryWorker.execute(retryJob);
    if (retrying.state !== 'RETRYING' || retrying.classification !== 'JOB_RETRYABLE_FAILURE') throw new Error('Retryable failure did not enter retrying state');
    if (retrying.job?.attempts !== 1 || retrying.job.errorClass !== 'JOB_RETRYABLE_FAILURE') throw new Error('Retryable failure attempt tracking failed');
    await retryWorker.shutdown();

    const exhaustedQueue = new BackgroundJobQueue({ name: 'exhausted', maxDepth: 2, dedupeTtlMs: 60000, redisAvailable: true, maxConcurrency: 1 });
    const exhaustedWorker = new BackgroundWorker(exhaustedQueue, {
      maxConcurrency: 1,
      timeoutMs: 10,
      handler: async () => {
        throw new Error('Transient dependency failure');
      },
    });
    await exhaustedWorker.start();
    const exhaustedJob = createQueueJob({ queueName: 'exhausted', type: 'analytics', payload: { userId: 'u-1' }, maxAttempts: 1, idempotencyKey: 'retry:exhausted' });
    const firstExhausted = await exhaustedWorker.execute(exhaustedJob);
    if (firstExhausted.state !== 'RETRYING' || firstExhausted.job?.attempts !== 1) throw new Error('Retry exhaustion did not record the remaining attempt');
    const exhausted = await exhaustedWorker.runOnce();
    if (exhausted.state !== 'DEAD_LETTERED' || exhausted.classification !== 'JOB_RETRYABLE_FAILURE') throw new Error('Failure classification did not reach a terminal state');
    if (exhausted.job?.attempts !== 1 || exhausted.job.errorClass !== 'JOB_RETRYABLE_FAILURE') throw new Error('Exhausted failure state tracking failed');
    await exhaustedWorker.shutdown();

    const permanentQueue = new BackgroundJobQueue({ name: 'permanent', maxDepth: 2, dedupeTtlMs: 60000, redisAvailable: true, maxConcurrency: 1 });
    const permanentWorker = new BackgroundWorker(permanentQueue, {
      maxConcurrency: 1,
      timeoutMs: 10,
      handler: async () => {
        throw new Error('Permanent failure');
      },
    });
    await permanentWorker.start();
    const permanent = await permanentWorker.execute(createQueueJob({ queueName: 'permanent', type: 'analytics', payload: { userId: 'u-1' }, idempotencyKey: 'retry:permanent' }));
    if (permanent.state !== 'DEAD_LETTERED' || permanent.classification !== 'JOB_PERMANENT_FAILURE') throw new Error('Permanent failure did not reach a terminal state');
    if (permanent.job?.attempts !== 0 || permanent.job.errorClass !== 'JOB_PERMANENT_FAILURE') throw new Error('Permanent failure incorrectly scheduled a retry');
    await permanentWorker.shutdown();

    const deadLetterQueue = new BackgroundJobQueue({ name: 'dead-letter', maxDepth: 2, dedupeTtlMs: 60000, redisAvailable: true, maxConcurrency: 1 });
    const deadLetterJob = deadLetterQueue.enqueue(createQueueJob({ queueName: 'dead-letter', type: 'analytics', payload: { userId: 'u-1' }, idempotencyKey: 'retry:dead-letter' }));
    deadLetterQueue.markDeadLetter(deadLetterJob.id, 'JOB_PERMANENT_FAILURE');
    let deadLetterHandlerCalled = false;
    const deadLetterWorker = new BackgroundWorker(deadLetterQueue, {
      maxConcurrency: 1,
      timeoutMs: 10,
      handler: async () => {
        deadLetterHandlerCalled = true;
        return { ok: true };
      },
    });
    await deadLetterWorker.start();
    const noWork = await deadLetterWorker.runOnce();
    if (noWork.state !== 'QUEUED' || noWork.id !== '' || deadLetterHandlerCalled) throw new Error('Dead-lettered job was returned as executable work');
    await deadLetterWorker.shutdown();

    const redisFailure = classifyRedisFailure('redis connection refused');
    if (redisFailure.code !== 'REDIS_UNAVAILABLE') throw new Error('Redis failure classification failed');
    const dbFailure = classifyDatabaseFailure('query timeout');
    if (dbFailure.code !== 'DATABASE_TIMEOUT') throw new Error('Database failure classification failed');

    const redacted = redactSensitiveData(JSON.stringify({ password: 'secret', redisUrl: 'redis://user:pass@localhost:6379/0', payload: { otp: '123456', message: 'hello' } }));
    if (redacted.includes('secret') || redacted.includes('pass@') || redacted.includes('123456')) throw new Error('Sensitive data redaction failed');

    const safe = redactSensitiveData(JSON.stringify({ queueName: 'notifications', type: 'send-email', payload: { userId: 'user-1' } }));
    if (!safe.includes('queueName') || !safe.includes('user-1')) throw new Error('Redaction must preserve safe metadata');

    const health = queue.health();
    if (health.state !== 'READY') throw new Error('Queue health should be ready when Redis is available');

    const unavailableQueue = new BackgroundJobQueue({ name: 'offline', maxDepth: 2, dedupeTtlMs: 60000, redisAvailable: false, maxConcurrency: 1 });
    const offlineHealth = unavailableQueue.health();
    if (offlineHealth.state !== 'UNAVAILABLE') throw new Error('Redis-unavailable queue health failed');

    const timedOutJob = createQueueJob({ queueName: 'slow', type: 'slow-job', payload: { userId: 'u-2' }, timeoutMs: 10, idempotencyKey: 'slow:1' });
    const timeoutWorker = new BackgroundWorker(new BackgroundJobQueue({ name: 'slow', maxDepth: 1, dedupeTtlMs: 60000, redisAvailable: true, maxConcurrency: 1 }), {
      maxConcurrency: 1,
      timeoutMs: 10,
      handler: async () => {
        await new Promise((resolve) => setTimeout(resolve, 200));
        return { ok: true };
      },
    });
    const timeoutResult = await timeoutWorker.execute(timedOutJob);
    if (timeoutResult.state !== 'TIMED_OUT') throw new Error('Job timeout handling failed');
    await timeoutWorker.shutdown();

    const queueSource = readFileSync(new URL('../../apps/api/src/modules/queues/redis-job-queue.ts', import.meta.url), 'utf8');
    if (/(?:from|require\()\s*["'](?:ioredis|pg|child_process)["']/.test(queueSource)) throw new Error('Browser/server boundary violation');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep58RedisQueuesWorkers();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
