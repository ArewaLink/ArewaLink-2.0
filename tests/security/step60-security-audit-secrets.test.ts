import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { testAuthGuard } from '../auth/auth-guard.test.ts';
import { testStep50EmailSmsOtp } from '../communications/step50-email-sms-otp.test.ts';
import { testStep51PaymentsBillingReconciliation } from '../payments/step51-payments-billing-reconciliation.test.ts';
import { testMediaPipelineFoundation } from '../media/media.test.ts';
import { normalizeApiError } from '../../apps/api/src/http/api-contracts.ts';
import { BadRequestException } from '@nestjs/common';

export async function testStep60SecurityAuditSecrets(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 60: Security Audit, Penetration-Test Readiness & Secrets Management';

  try {
    const auth = testAuthGuard();
    if (!auth.passed) throw new Error(`Authentication/RBAC boundary failed: ${auth.error || 'unknown'}`);

    const otp = await testStep50EmailSmsOtp();
    if (!otp.passed) throw new Error(`OTP security regression failed: ${otp.error || 'unknown'}`);

    const payments = await testStep51PaymentsBillingReconciliation();
    if (!payments.passed) throw new Error(`Payment/webhook security regression failed: ${payments.error || 'unknown'}`);

    const media = await testMediaPipelineFoundation();
    if (!media.passed) throw new Error(`Media ownership boundary failed: ${media.error || 'unknown'}`);

    const redacted = normalizeApiError(new Error('database password token stack trace'), 'req_security');
    if (redacted.error.code !== 'INTERNAL_ERROR' || JSON.stringify(redacted).match(/database|password|token|stack trace/i)) throw new Error('Security error redaction failed');

    const mainSource = readFileSync(new URL('../../apps/api/src/main.ts', import.meta.url), 'utf8');
    const authStoreSource = readFileSync(new URL('../../apps/api/src/modules/auth/auth.store.ts', import.meta.url), 'utf8');
    const authContextSource = readFileSync(new URL('../../src/context/AuthContext.tsx', import.meta.url), 'utf8');
    const webAuthSource = readFileSync(new URL('../../apps/web/src/auth/WebAuthModal.tsx', import.meta.url), 'utf8');
    const mobileAuthSource = readFileSync(new URL('../../apps/mobile/src/auth/MobileAuthFlow.tsx', import.meta.url), 'utf8');
    const browserSource = readFileSync(new URL('../../src/lib/browserApi.ts', import.meta.url), 'utf8');
    const mobileFiles = [
      readFileSync(new URL('../../apps/mobile/src/auth/MobileAuthFlow.tsx', import.meta.url), 'utf8'),
      readFileSync(new URL('../../apps/mobile/lib/screens/status_screen.dart', import.meta.url), 'utf8'),
    ].join('\n');

    if (!mainSource.includes("json({ limit: '1mb' })") || !mainSource.includes("X-Content-Type-Options") || !mainSource.includes("X-Frame-Options") || !mainSource.includes("Referrer-Policy")) throw new Error('HTTP security configuration is incomplete');
    if (!mainSource.includes("'x-request-id'") || !mainSource.includes("'traceparent'")) throw new Error('Correlation header CORS compatibility failed');
    if (!authStoreSource.includes("if (process.env.NODE_ENV === 'production') return;")) throw new Error('Production demo-account seeding guard is missing');
    if (/(ArewaPass2026|AdminSecure2026|ModSafe2026|ArewaKey2026)/.test(authContextSource) || /(ArewaPass2026|AdminSecure2026|ModSafe2026)/.test(webAuthSource) || /(ArewaPass2026|AdminSecure2026|ModSafe2026)/.test(mobileAuthSource)) throw new Error('Known credentials remain in client code');
    if (/(?:from|require\()\s*["'](?:pg|ioredis|child_process|fs|path|net|tls)["']/.test(browserSource)) throw new Error('Browser Node-only dependency boundary failed');
    if (/(ArewaPass2026|AdminSecure2026|ModSafe2026|JWT_SECRET\s*=\s*["'][^$])/.test(mobileFiles)) throw new Error('Mobile secret boundary failed');
    if (!browserSource.includes('/api/v1/') || !browserSource.includes('x-request-id') || !browserSource.includes('traceparent')) throw new Error('Browser API security compatibility failed');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep60SecurityAuditSecrets();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}