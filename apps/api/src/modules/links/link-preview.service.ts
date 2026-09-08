import dns from 'node:dns/promises';
import net from 'node:net';
import { LinkPreview } from '../../../../../packages/shared-types/src/index.ts';

export interface PreviewResponse { status: number; headers: Headers; body: string; url: string; }
export interface PreviewDependencies { fetch?: (input: string, init: RequestInit) => Promise<Response>; lookup?: (hostname: string) => Promise<Array<{ address: string; family: number }>>; now?: () => number; }

export class LinkPreviewService {
  private cache = new Map<string, LinkPreview>();
  private readonly fetcher: (input: string, init: RequestInit) => Promise<Response>;
  private readonly lookup: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  private readonly now: () => number;
  private readonly ttlMs = 15 * 60 * 1000;
  private readonly maxRedirects = 3;
  private readonly maxBytes = 512 * 1024;

  constructor(dependencies: PreviewDependencies = {}) {
    this.fetcher = dependencies.fetch || ((input, init) => fetch(input, init));
    this.lookup = dependencies.lookup || ((hostname) => dns.lookup(hostname, { all: true }));
    this.now = dependencies.now || (() => Date.now());
  }

  public extractUrl(content: string): string | undefined {
    const match = content.match(/https?:\/\/[^\s<>"']+/i);
    if (!match) return undefined;
    return this.normalizeUrl(match[0]);
  }

  public async previewContent(content: string): Promise<LinkPreview | undefined> {
    const url = this.extractUrl(content);
    return url ? this.get(url) : undefined;
  }

  public async get(rawUrl: string): Promise<LinkPreview | undefined> {
    const normalized = this.normalizeUrl(rawUrl);
    if (!normalized || !(await this.isSafeUrl(normalized))) return undefined;
    const cached = this.cache.get(normalized);
    if (cached && new Date(cached.expiresAt).getTime() > this.now()) return { ...cached };
    try {
      let current = normalized;
      let response: Response | undefined;
      for (let redirect = 0; redirect <= this.maxRedirects; redirect++) {
        if (!(await this.isSafeUrl(current))) return undefined;
        response = await this.fetcher(current, { redirect: 'manual', signal: AbortSignal.timeout(5000), headers: { accept: 'text/html,application/xhtml+xml' } });
        if (![301, 302, 303, 307, 308].includes(response.status)) break;
        const location = response.headers.get('location');
        if (!location || redirect === this.maxRedirects) return undefined;
        current = this.normalizeUrl(new URL(location, current).toString()) || '';
      }
      if (!response || !response.ok || !this.isHtml(response.headers.get('content-type'))) return undefined;
      const length = Number(response.headers.get('content-length') || 0);
      if (length > this.maxBytes) return undefined;
      const body = await this.readBounded(response);
      if (!body) return undefined;
      const preview = await this.parse(body, normalized, current);
      if (preview) this.cache.set(normalized, preview);
      return preview;
    } catch { return undefined; }
  }

  private normalizeUrl(raw: string): string | undefined {
    try {
      const url = new URL(raw.replace(/[),.!?;:]+$/, ''));
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname.length > 2048) return undefined;
      url.hash = '';
      return url.toString();
    } catch { return undefined; }
  }

  private async isSafeUrl(raw: string): Promise<boolean> {
    try {
      const url = new URL(raw);
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) return false;
      const host = url.hostname.toLowerCase();
      if (host === 'localhost' || host.endsWith('.localhost') || host === 'metadata.google.internal') return false;
      const addresses = await this.lookup(host);
      return addresses.length > 0 && addresses.every(({ address }) => !this.isPrivateIp(address));
    } catch { return false; }
  }

  private isPrivateIp(address: string): boolean {
    if (net.isIPv4(address)) {
      const [a, b] = address.split('.').map(Number);
      return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a >= 224);
    }
    if (net.isIPv6(address)) {
      const normalized = address.toLowerCase();
      return normalized === '::1' || normalized === '::' || normalized.startsWith('fe80:') || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('ff');
    }
    return true;
  }

  private isHtml(contentType: string | null): boolean { return !!contentType && /^(text\/html|application\/xhtml\+xml)(;|$)/i.test(contentType); }

  private async readBounded(response: Response): Promise<string | undefined> {
    const reader = response.body?.getReader();
    if (!reader) return undefined;
    const chunks: Uint8Array[] = []; let total = 0;
    while (true) { const { done, value } = await reader.read(); if (done) break; total += value.byteLength; if (total > this.maxBytes) return undefined; chunks.push(value); }
    return new TextDecoder().decode(Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))));
  }

  private async parse(html: string, requestedUrl: string, finalUrl: string): Promise<LinkPreview | undefined> {
    const meta = (property: string) => { const pattern = new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']*)["'][^>]*>`, 'i'); return pattern.exec(html)?.[1]; };
    const title = this.clean(meta('og:title') || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]);
    const description = this.clean(meta('og:description') || meta('description'));
    const imageCandidate = this.normalizeUrl(meta('og:image') ? new URL(meta('og:image')!, finalUrl).toString() : '');
    const imageUrl = imageCandidate && await this.isSafeUrl(imageCandidate) ? imageCandidate : undefined;
    const canonicalCandidate = this.normalizeUrl((/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i.exec(html)?.[1] && new URL((/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i.exec(html)?.[1])!, finalUrl).toString()) || finalUrl);
    const canonicalUrl = canonicalCandidate && await this.isSafeUrl(canonicalCandidate) ? canonicalCandidate : requestedUrl;
    const url = new URL(requestedUrl); const fetchedAt = new Date(this.now()).toISOString();
    return { url: requestedUrl, canonicalUrl, title, description, imageUrl, siteName: this.clean(meta('og:site_name') || url.hostname), domain: url.hostname, fetchedAt, expiresAt: new Date(this.now() + this.ttlMs).toISOString(), status: 'ready' };
  }

  private clean(value?: string): string | undefined { return value?.replace(/<[^>]+>/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500) || undefined; }
}
