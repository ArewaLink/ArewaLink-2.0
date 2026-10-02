import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { closeDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { testStep53Localization } from '../localization/step53-localization-i18n.test.ts';
import { testStep54Accessibility } from '../accessibility/step54-accessibility.test.ts';
import { testStep55PerformanceOffline } from '../performance/step55-performance-offline.test.ts';
import { testStep56Observability } from '../observability/step56-observability.test.ts';
import { testStep57DatabaseScalingBackupDr } from '../database/step57-database-scaling-backup-dr.test.ts';
import { testStep58RedisQueuesWorkers } from '../queues/step58-redis-queues-workers.test.ts';
import { testStep59ApiHardeningVersioningContracts } from '../api/step59-api-hardening-versioning-contracts.test.ts';
import { testStep60SecurityAuditSecrets } from '../security/step60-security-audit-secrets.test.ts';
import { testStep61DataGovernanceRetention } from '../privacy/step61-data-governance-retention.test.ts';
import { testAuthGuard } from '../auth/auth-guard.test.ts';
import { testStep50EmailSmsOtp } from '../communications/step50-email-sms-otp.test.ts';
import { testStep51PaymentsBillingReconciliation } from '../payments/step51-payments-billing-reconciliation.test.ts';
import { testGlobalSearchFoundation } from '../search/search.test.ts';

type TestResult = { name: string; passed: boolean; error?: string };

async function runCase(label: string, test: () => TestResult | Promise<TestResult>): Promise<void> {
  const result = await test();
  if (!result.passed) throw new Error(`${label}: ${result.error || 'failed'}`);
}

export async function testStep62AutomatedTestingE2eRegression(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 62: Automated Testing, E2E & Regression Certification';
  try {
    const packageSource = readFileSync(new URL('../../package.json', import.meta.url), 'utf8');
    const runnerSource = readFileSync(new URL('../foundation/run-tests.ts', import.meta.url), 'utf8');
    const browserVerification = readFileSync(new URL('../../src/components/VerificationRunner.tsx', import.meta.url), 'utf8');
    const appSource = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
    const browserApi = readFileSync(new URL('../../src/lib/browserApi.ts', import.meta.url), 'utf8');
    const mobileAuth = readFileSync(new URL('../../apps/mobile/src/auth/MobileAuthFlow.tsx', import.meta.url), 'utf8');
    const mobileReadme = readFileSync(new URL('../../apps/mobile/README.md', import.meta.url), 'utf8');

    if (!packageSource.includes('"test": "tsx tests/foundation/run-tests.ts"')) throw new Error('Existing CI-friendly test command is missing');
    if (!runnerSource.includes('async function runAllTests') || !runnerSource.includes('TOTAL:')) throw new Error('Foundation runner architecture was not detected');
    if (runnerSource.includes('step62-automated-testing-e2e-regression')) throw new Error('Step 62 certification would recurse through the foundation runner');
    if (!browserVerification.includes('Browser runtime is available') || !browserVerification.includes('Root application is mounted') || !browserVerification.includes('Node-backed integration suite')) throw new Error('Existing browser verification boundary is incomplete');
    if (!appSource.includes('VerificationRunner')) throw new Error('Browser verification surface is not reachable from the application');
    if (/(?:from|require\()\s*["'](?:pg|ioredis|child_process|fs|path|net|tls)["']/.test(browserApi)) throw new Error('Browser API imports a server-only dependency');
    if (/(?:ArewaPass2026|AdminSecure2026|ModSafe2026|accessToken|refreshToken)/.test(mobileAuth)) throw new Error('Mobile test boundary contains credentials or tokens');
    if (!mobileReadme.includes('Architectural Boundaries') || !mobileReadme.includes('lib/core')) throw new Error('Mobile boundary documentation is missing');

    await runCase('authentication and RBAC', testAuthGuard);
    await runCase('OTP communications', testStep50EmailSmsOtp);
    await runCase('payment and webhook contracts', testStep51PaymentsBillingReconciliation);
    await runCase('search authorization and privacy', testGlobalSearchFoundation);
    await runCase('localization', testStep53Localization);
    await runCase('accessibility', testStep54Accessibility);
    await runCase('performance and offline', testStep55PerformanceOffline);
    await runCase('observability', testStep56Observability);
    await runCase('database reliability', testStep57DatabaseScalingBackupDr);
    await runCase('queues and workers', testStep58RedisQueuesWorkers);
    await runCase('API hardening', testStep59ApiHardeningVersioningContracts);
    await runCase('security', testStep60SecurityAuditSecrets);
    await runCase('privacy and retention', testStep61DataGovernanceRetention);

    const workflowAssertions = [
      browserApi.includes('/api/v1/') && browserApi.includes('x-request-id'),
      browserApi.includes('Authorization') || browserApi.includes('authorization'),
      browserVerification.includes('status: \'passed\'') && browserVerification.includes('status: \'blocked\''),
      packageSource.includes('tsx') && packageSource.includes('build'),
    ];
    if (workflowAssertions.some((assertion) => !assertion)) throw new Error('Cross-module browser/API workflow contract failed');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await testStep62AutomatedTestingE2eRegression();
    const message = result.passed ? 'PASS: ' + result.name : 'FAIL: ' + result.name + ': ' + (result.error || 'Unknown error');
    console.log(message);
    if (!result.passed) process.exitCode = 1;
  } finally {
    await closeDatabasePool();
  }
}
