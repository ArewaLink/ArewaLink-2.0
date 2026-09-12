import { Catch, type ArgumentsHost, type ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { safeCorrelationId } from '../observability.ts';

export const API_VERSION = 'v1';
export const API_PREFIX = `/api/${API_VERSION}`;
export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_QUERY_VALUE_LENGTH = 256;

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'REQUEST_TOO_LARGE'
  | 'UNSUPPORTED_OPERATION'
  | 'DEPENDENCY_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export interface PaginationContract {
  page: number;
  limit: number;
  offset: number;
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: ApiErrorCode;
    message: string;
    requestId: string;
  };
}

export function createRequestId(input: unknown): string {
  return safeCorrelationId(input) || `req_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
}

export function resolveApiVersion(path: string): string | undefined {
  const match = path.match(/^\/api\/(v\d+)(?:\/|$)/);
  return match?.[1] === API_VERSION ? API_VERSION : undefined;
}

export function parsePagination(input: { page?: unknown; limit?: unknown; offset?: unknown } = {}): PaginationContract {
  const page = input.page === undefined || input.page === '' ? 1 : Number(input.page);
  const limit = input.limit === undefined || input.limit === '' ? DEFAULT_PAGE_SIZE : Number(input.limit);
  const offset = input.offset === undefined || input.offset === '' ? (page - 1) * limit : Number(input.offset);

  if (!Number.isInteger(page) || page < 1) throw new Error('INVALID_PAGE');
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) throw new Error('INVALID_LIMIT');
  if (!Number.isInteger(offset) || offset < 0) throw new Error('INVALID_OFFSET');
  return { page, limit, offset };
}

export function validateSort(input: unknown, allowedFields: readonly string[]): string | undefined {
  if (input === undefined || input === '') return undefined;
  if (typeof input !== 'string' || input.length > MAX_QUERY_VALUE_LENGTH) throw new Error('INVALID_SORT');
  const parts = input.split(':');
  if (parts.length > 2) throw new Error('INVALID_SORT');
  const [field, direction = 'asc'] = parts;
  if (!allowedFields.includes(field) || !['asc', 'desc'].includes(direction.toLowerCase())) throw new Error('INVALID_SORT');
  return `${field}:${direction.toLowerCase()}`;
}

function errorCodeForStatus(status: number): ApiErrorCode {
  if (status === HttpStatus.BAD_REQUEST) return 'VALIDATION_ERROR';
  if (status === HttpStatus.UNAUTHORIZED) return 'UNAUTHORIZED';
  if (status === HttpStatus.FORBIDDEN) return 'FORBIDDEN';
  if (status === HttpStatus.NOT_FOUND) return 'NOT_FOUND';
  if (status === HttpStatus.CONFLICT) return 'CONFLICT';
  if (status === HttpStatus.TOO_MANY_REQUESTS) return 'RATE_LIMITED';
  if (status === HttpStatus.PAYLOAD_TOO_LARGE) return 'REQUEST_TOO_LARGE';
  if (status === HttpStatus.SERVICE_UNAVAILABLE) return 'DEPENDENCY_UNAVAILABLE';
  return 'INTERNAL_ERROR';
}

function safeMessage(status: number, response: unknown): string {
  if (status >= 500) return status === HttpStatus.SERVICE_UNAVAILABLE ? 'A required service is unavailable.' : 'An internal error occurred.';
  if (typeof response === 'object' && response !== null && 'message' in response) {
    const message = (response as { message?: unknown }).message;
    if (Array.isArray(message)) return 'Request validation failed.';
    if (typeof message === 'string' && message.length <= MAX_QUERY_VALUE_LENGTH) return message;
  }
  return 'The request could not be completed.';
}

export function normalizeApiError(exception: unknown, requestId: string): ApiErrorBody {
  const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
  return {
    success: false,
    error: {
      code: errorCodeForStatus(status),
      message: safeMessage(status, exception instanceof HttpException ? exception.getResponse() : undefined),
      requestId: createRequestId(requestId),
    },
  };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const requestId = createRequestId(request.header('x-request-id'));
    response.setHeader('x-request-id', requestId);
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    response.status(status).json(normalizeApiError(exception, requestId));
  }
}