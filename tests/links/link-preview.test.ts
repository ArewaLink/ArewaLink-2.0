import { LinkPreviewService } from '../../apps/api/src/modules/links/link-preview.service.ts';

const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];
const privateLookup = async () => [{ address: '127.0.0.1', family: 4 }];
const htmlResponse = (body: string, headers: Record<string, string> = { 'content-type': 'text/html' }) => new Response(body, { status: 200, headers });

export async function testLinkPreviews(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 23: Link preview URL safety, SSRF protection and bounded cache';
  try {
    const html = '<html><head><title>Safe &amp; Useful</title><meta name="description" content="A <b>safe</b> page"><meta property="og:site_name" content="Example"></head></html>';
    let fetchCount = 0;
    const service = new LinkPreviewService({ lookup: publicLookup, fetch: async (url) => { fetchCount += 1; if (url.includes('redirect')) return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/private' } }); return htmlResponse(html); }, now: () => 1000000 });
    const preview = await service.get('https://example.com/page).');
    if (!preview || preview.title !== 'Safe &amp; Useful' || preview.description?.includes('<') || preview.domain !== 'example.com') throw new Error('Safe metadata was not sanitized or parsed correctly');
    await service.get('https://example.com/page');
    if (fetchCount !== 1) throw new Error('Preview cache was not used');
    if (service.extractUrl('javascript:alert(1)') || service.extractUrl('ftp://example.com')) throw new Error('Unsafe protocol was detected as a supported URL');
    const privateService = new LinkPreviewService({ lookup: privateLookup, fetch: async () => htmlResponse(html) });
    if (await privateService.get('http://localhost/private') || await privateService.get('http://127.0.0.1/private')) throw new Error('Private destination was not rejected');
    const redirectService = new LinkPreviewService({ lookup: async (hostname) => hostname === '127.0.0.1' ? [{ address: '127.0.0.1', family: 4 }] : publicLookup(), fetch: async (url) => url.includes('redirect') ? new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/private' } }) : htmlResponse(html) });
    if (await redirectService.get('https://example.com/redirect')) throw new Error('Unsafe redirect was followed');
    const binaryService = new LinkPreviewService({ lookup: publicLookup, fetch: async () => htmlResponse('binary', { 'content-type': 'application/pdf' }) });
    if (await binaryService.get('https://example.com/file.pdf')) throw new Error('Unsupported content type was accepted');
    return { name, passed: true };
  } catch (error: any) { return { name, passed: false, error: error?.message || String(error) }; }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/link-preview.test.ts')) testLinkPreviews().then((result) => { console.log(result); if (!result.passed) process.exitCode = 1; });
