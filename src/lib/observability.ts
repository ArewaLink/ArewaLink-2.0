export interface ClientCorrelation {
  requestId: string;
  traceId: string;
}

export function createClientCorrelation(): ClientCorrelation {
  const uuid = () => globalThis.crypto?.randomUUID?.().replaceAll('-', '') || `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
  const traceId = `${uuid()}${uuid()}`.slice(0, 32);
  return { requestId: `req_${uuid().slice(0, 20)}`, traceId };
}

export function safeClientError(error: unknown): { category: 'network' | 'aborted' | 'unknown'; message: string } {
  if (error instanceof DOMException && error.name === 'AbortError') return { category: 'aborted', message: 'Request cancelled' };
  if (error instanceof TypeError) return { category: 'network', message: 'Network request failed' };
  return { category: 'unknown', message: error instanceof Error ? error.message.slice(0, 160) : 'Request failed' };
}
