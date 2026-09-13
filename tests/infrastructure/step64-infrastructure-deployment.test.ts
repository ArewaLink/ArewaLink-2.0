import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function testStep64InfrastructureDeployment(): { name: string; passed: boolean; error?: string } {
  const name = 'Step 64: Infrastructure as Code, Production Environment & Deployment';

  try {
    const contract = JSON.parse(readFileSync(new URL('../../infrastructure/environment-contract.json', import.meta.url), 'utf8')) as Record<string, any>;
    const compose = readFileSync(new URL('../../infrastructure/docker-compose.yml', import.meta.url), 'utf8');
    const deploymentDocs = readFileSync(new URL('../../docs/INFRASTRUCTURE_DEPLOYMENT.md', import.meta.url), 'utf8');
    const releaseDocs = readFileSync(new URL('../../docs/RELEASE_ENGINEERING.md', import.meta.url), 'utf8');
    const workflow = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
    const packageJson = readFileSync(new URL('../../package.json', import.meta.url), 'utf8');

    if (contract.runtime?.frontendPort !== 3000 || contract.runtime?.apiPort !== 4000 || contract.runtime?.apiPrefix !== '/api/v1') throw new Error('Runtime boundary contract changed');
    if (contract.runtime?.healthPath !== '/api/v1/health') throw new Error('Health endpoint contract is missing');
    if (contract.database?.applicationDatabase !== 'arewalink_v2_db' || contract.database?.engine !== 'postgresql' || contract.database?.version !== '16') throw new Error('PostgreSQL deployment contract is incomplete');
    if (contract.redis?.engine !== 'redis' || contract.redis?.version !== '7' || contract.redis?.databaseIndexVariable !== 'REDIS_DB') throw new Error('Redis deployment contract is incomplete');
    for (const environment of ['development', 'staging', 'production']) {
      if (!contract.environments?.[environment]?.appEnv || !contract.environments[environment].secretSource) throw new Error(`Environment contract is incomplete: ${environment}`);
    }
    if (contract.deploymentSafety?.productionDeploymentAutomated !== false || contract.deploymentSafety?.cloudProvisioningAutomated !== false || contract.deploymentSafety?.databaseMigrationsAutomated !== false) throw new Error('Production safety gates are not disabled');
    if (!contract.database.legacyDatabaseGuard.includes('arewalink_db')) throw new Error('Legacy database guard is missing');
    if (!compose.includes('postgres:16-alpine') || !compose.includes('redis:7-alpine') || !compose.includes('arewalink_v2_db') || compose.includes('arewalink_db')) throw new Error('Local infrastructure topology is unsafe or incomplete');
    if (!deploymentDocs.includes('development') || !deploymentDocs.includes('staging') || !deploymentDocs.includes('production') || !deploymentDocs.includes('/api/v1/health')) throw new Error('Deployment documentation is incomplete');
    if (/(?:\bpassword\b|\bsecret\b|\btoken\b|\bprivate[_-]?key\b)\s*[:=]\s*["'][^$"']+/i.test(`${JSON.stringify(contract)}\n${deploymentDocs}\n${compose}`)) throw new Error('Hard-coded infrastructure secret detected');
    if (/terraform\s+apply|pulumi\s+up|kubectl\s+apply|docker\s+push|git\s+(?:add|commit|push)|DROP\s+DATABASE/i.test(`${deploymentDocs}\n${workflow}`)) throw new Error('Unsafe deployment command appears in local contract');
    if (!releaseDocs.includes('staging') || !workflow.includes('npm ci') || !packageJson.includes('"build": "vite build"')) throw new Error('Step 63 integration contract is missing');
    if (workflow.includes('DATABASE_URL') || workflow.includes('DB_PASSWORD') || workflow.includes('REDIS_PASSWORD')) throw new Error('CI workflow requests production service credentials');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = testStep64InfrastructureDeployment();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
