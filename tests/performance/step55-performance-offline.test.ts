import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { BoundedMemoryCache, DEFAULT_RETRY_POLICY, OfflineOperationQueue, cacheKey, isSafeOfflineOperation, retryDelay } from '../../src/lib/performance.ts';
import { translate } from '../../src/localization.ts';

export async function testStep55PerformanceOffline(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 55: Performance, Caching & Offline-First Reliability';
  try {
    const cache = new BoundedMemoryCache();
    cache.set('public', { value: 1 }, 100, 1000);
    if (cache.get<{ value: number }>('public', 1099)?.value !== 1 || cache.get('public', 1100) !== undefined) throw new Error('Cache TTL/expiration contract failed');
    cache.set('account-a', 'private-a', 1000);
    cache.set('account-b', 'private-b', 1000);
    if (cache.get('account-a') !== 'private-a' || cache.get('account-b') !== 'private-b') throw new Error('Account cache isolation failed');
    cache.invalidate('account-a');
    if (cache.get('account-a') !== undefined || cache.get('account-b') !== 'private-b') throw new Error('Scoped cache invalidation failed');
    if (cacheKey('/api/v1/localization/languages', 'Bearer account-a') === cacheKey('/api/v1/localization/languages', 'Bearer account-b')) throw new Error('Authorization-scoped cache keys collided');

    if (retryDelay(1) !== DEFAULT_RETRY_POLICY.baseDelayMs || retryDelay(3) !== 1000 || retryDelay(20) !== DEFAULT_RETRY_POLICY.maxDelayMs) throw new Error('Retry backoff bounds failed');
    if (!isSafeOfflineOperation('/api/v1/conversations/123/messages', 'POST')) throw new Error('Safe message operation was rejected from offline queue');
    for (const path of ['/api/v1/auth/login', '/api/v1/communications/otp/verify', '/api/v1/payments/intents', '/api/v1/fraud/evaluate']) {
      if (isSafeOfflineOperation(path, 'POST')) throw new Error(`Sensitive operation was allowed offline: ${path}`);
    }
    const queue = new OfflineOperationQueue();
    const first = queue.enqueue({ path: '/api/v1/conversations/123/messages', method: 'POST', body: '{"content":"hello"}' });
    const duplicate = queue.enqueue({ path: '/api/v1/conversations/123/messages', method: 'POST', body: '{"content":"hello"}' });
    if (first.id !== duplicate.id || queue.list().length !== 1) throw new Error('Offline queue duplicate prevention failed');
    queue.remove(first.id);
    if (queue.list().length !== 0) throw new Error('Offline queue removal failed');
    try { queue.enqueue({ path: '/api/v1/payments/intents', method: 'POST', body: '{}' }); throw new Error('Sensitive offline queue operation was accepted'); } catch (error: any) { if (error.message !== 'OFFLINE_OPERATION_NOT_ALLOWED') throw error; }

    const browserApi = await readFile(new URL('../../src/lib/browserApi.ts', import.meta.url), 'utf8');
    if (!browserApi.includes('CACHEABLE_GETS') || !browserApi.includes('DEFAULT_RETRY_POLICY') || !browserApi.includes('BrowserPerformanceService')) throw new Error('Browser performance integration contract missing');
    if (translate('settings.language.title', 'ha') !== 'Harshe') throw new Error('Step 53 localization compatibility failed');
    if (!browserApi.includes('AbortSignal') && !browserApi.includes('options.signal')) throw new Error('Request cancellation contract missing');
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep55PerformanceOffline();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
