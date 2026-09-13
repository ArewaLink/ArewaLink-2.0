import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function testStep66ProductionLaunchStoreReadiness(): { name: string; passed: boolean; error?: string } {
  const name = 'Step 66: Production Launch, Store Readiness & Release Certification';

  try {
    const contract = JSON.parse(readFileSync(new URL('../../infrastructure/production-release-contract.json', import.meta.url), 'utf8')) as Record<string, any>;
    const releaseDoc = readFileSync(new URL('../../docs/PRODUCTION_RELEASE_CERTIFICATION.md', import.meta.url), 'utf8');

    if (!contract.releaseIdentity || !contract.productionEnvironment || !contract.applicationHealth || !contract.buildCertification || !contract.regressionCertification || !contract.databaseReleaseReadiness || !contract.redisRuntimeReadiness || !contract.securityReleaseGate || !contract.storeReadiness || !contract.releaseGate) throw new Error('Missing release certification contract sections');

    if (contract.releaseIdentity?.name !== 'ArewaLink 2.0') throw new Error('Release identity mismatch');
    if (contract.productionEnvironment?.apiPrefix !== '/api/v1') throw new Error('Canonical API prefix missing');
    if (contract.productionEnvironment?.healthEndpoint !== '/api/v1/health') throw new Error('Health endpoint missing');
    if (contract.productionEnvironment?.databaseTarget !== 'arewalink_v2_db') throw new Error('Production database target is incorrect');
    if (contract.productionEnvironment?.legacyDatabaseUsage !== 'The legacy database is prohibited for application production deployment') throw new Error('Legacy database protection missing');

    for (const concept of ['liveness', 'readiness', 'apiAvailability', 'databaseConnectivity', 'redisConnectivity', 'dependencyHealth', 'degradedStateHandling', 'unavailableStateHandling']) {
      if (!contract.applicationHealth?.[concept]) throw new Error(`Missing health certification concept: ${concept}`);
    }

    for (const concept of ['release version contract', 'Git commit/SHA', 'release candidate', 'build identification', 'environment identification']) {
      if (!releaseDoc.includes(concept)) throw new Error(`Missing release identity concept: ${concept}`);
    }

    for (const gate of ['production frontend', 'production API', 'database target', 'Redis dependency', 'environment separation', 'production secrets', 'no development credentials', 'no demo credentials', 'no test accounts in production']) {
      if (!releaseDoc.toLowerCase().includes(gate.toLowerCase())) throw new Error(`Missing production environment gate: ${gate}`);
    }

    for (const item of ['liveness', 'readiness', 'API availability', 'Database connectivity', 'Redis connectivity', 'Dependency health', 'Degraded state', 'Unavailable state']) {
      if (!releaseDoc.includes(item)) throw new Error(`Missing health certification section: ${item}`);
    }

    if (!contract.databaseReleaseReadiness?.correctProductionDatabaseTarget || !contract.databaseReleaseReadiness?.prohibitionOnUnapprovedProductionMigrations) throw new Error('Database release-readiness gate incomplete');
    if (!contract.redisRuntimeReadiness?.redisAvailability || !contract.redisRuntimeReadiness?.productionConfigurationSeparation) throw new Error('Redis runtime-readiness gate incomplete');
    if (!contract.securityReleaseGate?.noHardCodedProductionSecrets || !contract.securityReleaseGate?.noDemoCredentials || !contract.securityReleaseGate?.idorProtections) throw new Error('Security release gate incomplete');
    if (!contract.storeReadiness?.androidApplicationIdentity || !contract.storeReadiness?.versionName || !contract.storeReadiness?.versionCode || !contract.storeReadiness?.releaseSigning) throw new Error('Store readiness checklist incomplete');
    if (!contract.releaseGate?.notProductionDeployment) throw new Error('No explicit non-deployment restriction present');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = testStep66ProductionLaunchStoreReadiness();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
