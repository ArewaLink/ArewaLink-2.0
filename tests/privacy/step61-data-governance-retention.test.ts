import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { testStep50EmailSmsOtp } from '../communications/step50-email-sms-otp.test.ts';
import { testStep51PaymentsBillingReconciliation } from '../payments/step51-payments-billing-reconciliation.test.ts';
import { testMediaPipelineFoundation } from '../media/media.test.ts';
import { testDisappearingMessages } from '../retention/disappearing-messages.test.ts';
import { DATA_GOVERNANCE_CATALOG, classifyData, getRetentionPolicy, isRetentionDue, lifecycleFor, sanitizeForExport } from '../../apps/api/src/modules/privacy/data-governance.ts';

export async function testStep61DataGovernanceRetention(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 61: Data Governance, Privacy Compliance & Retention';
  try {
    if (classifyData('account_profile') !== 'PERSONAL' || classifyData('otp_challenge') !== 'SENSITIVE' || classifyData('public_profile') !== 'PUBLIC') throw new Error('Data classification contract failed');
    if (DATA_GOVERNANCE_CATALOG.some((item) => !item.category || !item.purpose || !item.retention.policyKey)) throw new Error('Governance catalog is incomplete');
    if (lifecycleFor('account_profile', true) !== 'PENDING_DELETION' || lifecycleFor('financial_record', true) !== 'RETAINED' || lifecycleFor('public_profile', true) !== 'ANONYMIZED') throw new Error('Deletion lifecycle policy failed');
    if (getRetentionPolicy('otp_challenge').kind !== 'SECURITY' || getRetentionPolicy('financial_record').kind !== 'FINANCIAL') throw new Error('Retention policy classification failed');
    const now = new Date('2026-09-12T00:00:00.000Z');
    if (!isRetentionDue('2026-09-01T00:00:00.000Z', 7, now) || isRetentionDue('2026-09-10T00:00:00.000Z', 7, now)) throw new Error('Retention due calculation failed');

    const exported = sanitizeForExport({ userId: 'user-1', name: 'Amina', passwordHash: 'hidden', accessToken: 'hidden', otp: '123456', securityEvents: [{ type: 'LOGIN' }], financialRecord: { amount: 10 }, message: 'safe text' });
    const exportText = JSON.stringify(exported);
    if (!exportText.includes('Amina') || !exportText.includes('safe text') || /hidden|123456|securityEvents|financialRecord/.test(exportText)) throw new Error('Privacy-safe export filtering failed');

    const otp = await testStep50EmailSmsOtp();
    if (!otp.passed) throw new Error(`OTP privacy/retention regression failed: ${otp.error || 'unknown'}`);
    const payments = await testStep51PaymentsBillingReconciliation();
    if (!payments.passed) throw new Error(`Financial data protection regression failed: ${payments.error || 'unknown'}`);
    const media = await testMediaPipelineFoundation();
    if (!media.passed) throw new Error(`Media privacy regression failed: ${media.error || 'unknown'}`);
    const disappearing = await testDisappearingMessages();
    if (!disappearing.passed) throw new Error(`Message retention regression failed: ${disappearing.error || 'unknown'}`);

    const browser = readFileSync(new URL('../../src/lib/browserApi.ts', import.meta.url), 'utf8');
    const mobile = readFileSync(new URL('../../apps/mobile/src/auth/MobileAuthFlow.tsx', import.meta.url), 'utf8');
    const observability = readFileSync(new URL('../../apps/api/src/observability.ts', import.meta.url), 'utf8');
    if (/(?:from|require\()\s*["'](?:pg|ioredis|child_process|fs|path)["']/.test(browser)) throw new Error('Browser privacy boundary failed');
    if (/(?:ArewaPass2026|AdminSecure2026|ModSafe2026|accessToken|refreshToken)/.test(mobile)) throw new Error('Mobile secret privacy boundary failed');
    if (!observability.includes('safeCorrelationId') || !observability.includes('observabilityMetrics')) throw new Error('Observability privacy integration failed');
    if (!browser.includes('/api/v1/') || !browser.includes('responseCache')) throw new Error('Browser API/cache compatibility failed');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep61DataGovernanceRetention();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}