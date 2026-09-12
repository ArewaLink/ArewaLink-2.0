import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { BadRequestException, ForbiddenException, HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import {
  API_PREFIX,
  API_VERSION,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  createRequestId,
  normalizeApiError,
  parsePagination,
  resolveApiVersion,
  validateSort,
} from '../../apps/api/src/http/api-contracts.ts';

export async function testStep59ApiHardeningVersioningContracts(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 59: API Hardening, Versioning & Developer Contracts';

  try {
    if (API_VERSION !== 'v1' || API_PREFIX !== '/api/v1') throw new Error('Canonical API version contract failed');
    if (resolveApiVersion('/api/v1/health') !== 'v1') throw new Error('Canonical /api/v1 path was not recognized');
    if (resolveApiVersion('/api/v2/health') !== undefined || resolveApiVersion('/api/v10/health') !== undefined) throw new Error('Unsupported future API version was silently accepted');

    const defaultPagination = parsePagination();
    if (defaultPagination.page !== 1 || defaultPagination.limit !== DEFAULT_PAGE_SIZE || defaultPagination.offset !== 0) throw new Error('Pagination defaults failed');
    const boundedPagination = parsePagination({ page: '2', limit: String(MAX_PAGE_SIZE) });
    if (boundedPagination.offset !== MAX_PAGE_SIZE) throw new Error('Pagination offset calculation failed');
    for (const invalid of [{ page: 0 }, { page: -1 }, { limit: 0 }, { limit: MAX_PAGE_SIZE + 1 }, { offset: -1 }, { limit: 'not-a-number' }]) {
      try {
        parsePagination(invalid);
        throw new Error('Malformed pagination was accepted');
      } catch (error) {
        if (error instanceof Error && error.message === 'Malformed pagination was accepted') throw error;
      }
    }

    if (validateSort('createdAt:desc', ['createdAt', 'updatedAt']) !== 'createdAt:desc') throw new Error('Supported sort contract failed');
    for (const invalid of ['createdAt:drop table', 'password:asc', 'createdAt:asc:extra']) {
      try {
        validateSort(invalid, ['createdAt', 'updatedAt']);
        throw new Error('Unsafe sort expression was accepted');
      } catch (error) {
        if (error instanceof Error && error.message === 'Unsafe sort expression was accepted') throw error;
      }
    }

    if (createRequestId('req_safe-123') !== 'req_safe-123') throw new Error('Trusted request ID was not preserved');
    if (createRequestId('unbounded request id with spaces').startsWith('unbounded')) throw new Error('Unsafe request ID was accepted');
    const validation = normalizeApiError(new BadRequestException({ message: ['email must be an email'], password: 'must not leak' }), 'req_validation');
    if (validation.success || validation.error.code !== 'VALIDATION_ERROR' || validation.error.requestId !== 'req_validation' || validation.error.message !== 'Request validation failed.') throw new Error('Validation error contract failed');
    const unauthorized = normalizeApiError(new UnauthorizedException(), 'req_auth');
    const forbidden = normalizeApiError(new ForbiddenException(), 'req_forbidden');
    if (unauthorized.error.code !== 'UNAUTHORIZED' || forbidden.error.code !== 'FORBIDDEN') throw new Error('Authorization error contract failed');
    const dependency = normalizeApiError(new HttpException('dependency unavailable', HttpStatus.SERVICE_UNAVAILABLE), 'req_dependency');
    if (dependency.error.code !== 'DEPENDENCY_UNAVAILABLE' || dependency.error.message !== 'A required service is unavailable.') throw new Error('Dependency error contract failed');
    const internal = normalizeApiError(new Error('secret database password'), 'req_internal');
    if (internal.error.code !== 'INTERNAL_ERROR' || JSON.stringify(internal).match(/secret|password|database/i)) throw new Error('Internal error redaction failed');

    const mainSource = readFileSync(new URL('../../apps/api/src/main.ts', import.meta.url), 'utf8');
    const observabilitySource = readFileSync(new URL('../../apps/api/src/observability.ts', import.meta.url), 'utf8');
    const browserSource = readFileSync(new URL('../../src/lib/browserApi.ts', import.meta.url), 'utf8');
    if (!mainSource.includes('API_PREFIX') || !mainSource.includes('ApiExceptionFilter') || !mainSource.includes('ValidationPipe')) throw new Error('API hardening was not registered at bootstrap');
    if (!observabilitySource.includes('x-request-id') || !observabilitySource.includes('traceparent') || !observabilitySource.includes('observabilityMetrics')) throw new Error('Step 56 observability integration was not preserved');
    if (/(?:from|require\()\s*["'](?:pg|ioredis|child_process|fs|path)["']/.test(browserSource)) throw new Error('Browser/server boundary violation');
    if (!browserSource.includes('/api/v1/')) throw new Error('Browser API backward compatibility failed');
    const contractSource = readFileSync(new URL('../../apps/api/src/http/api-contracts.ts', import.meta.url), 'utf8');
    if (!contractSource.includes("API_PREFIX = `/api/${API_VERSION}`") || !contractSource.includes("API_VERSION = 'v1'")) throw new Error('API v1 fallback compatibility failed');
    if (JSON.stringify({ code: validation.error.code }).match(/hausa|english/i)) throw new Error('API error code was not localization-neutral');
    if (contractSource.includes('ioredis')) throw new Error('API contract module imported Redis implementation');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep59ApiHardeningVersioningContracts();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}