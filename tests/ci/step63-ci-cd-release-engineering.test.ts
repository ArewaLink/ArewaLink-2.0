import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function testStep63CiCdReleaseEngineering(): { name: string; passed: boolean; error?: string } {
  const name = 'Step 63: CI/CD, Staging & Release Engineering';

  try {
    const workflow = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
    const releaseContract = readFileSync(new URL('../../docs/RELEASE_ENGINEERING.md', import.meta.url), 'utf8');
    const packageJson = readFileSync(new URL('../../package.json', import.meta.url), 'utf8');
    const foundationRunner = readFileSync(new URL('../foundation/run-tests.ts', import.meta.url), 'utf8');
    const workflowAndDocs = `${workflow}\n${releaseContract}`;

    if (!/\bpull_request:\s*/.test(workflow) || !/branches:\s*\r?\n\s*- main/.test(workflow)) throw new Error('PR/main CI triggers are incomplete');
    if (!workflow.includes('actions/checkout@v4') || !workflow.includes('actions/setup-node@v4')) throw new Error('Deterministic CI setup is incomplete');
    if (!workflow.includes('cache: npm') || !workflow.includes('cache-dependency-path: package-lock.json')) throw new Error('package-lock.json caching contract is missing');
    if (!workflow.includes('run: npm ci')) throw new Error('CI does not use deterministic npm ci installation');
    for (const command of ['npm run lint', 'npx tsx tests/foundation/run-tests.ts', 'npx tsx tests/e2e/step62-automated-testing-e2e-regression.test.ts', 'npm run build']) {
      if (!workflow.includes(command)) throw new Error(`CI gate is missing: ${command}`);
    }
    if (!/permissions:\s*\r?\n\s*contents: read/.test(workflow) || !workflow.includes('cancel-in-progress: true')) throw new Error('CI safety controls are incomplete');
    if (!packageJson.includes('"lint": "tsc --noEmit"') || !packageJson.includes('"build": "vite build"') || !packageJson.includes('"test": "tsx tests/foundation/run-tests.ts"')) throw new Error('Workflow references changed or missing project scripts');
    if (foundationRunner.includes('step63-ci-cd-release-engineering')) throw new Error('Protected foundation runner would recurse into Step 63');
    if (!releaseContract.includes('development') || !releaseContract.includes('staging') || !releaseContract.includes('production')) throw new Error('Environment separation contract is incomplete');
    if (!releaseContract.includes('arewalink_db') || !releaseContract.includes('APP_ENV=staging') || !releaseContract.includes('API prefix `/api/v1`')) throw new Error('Staging safety contract is incomplete');
    if (!releaseContract.includes('human release approval') || !releaseContract.includes('outside Step 63')) throw new Error('Release gate boundary is incomplete');
    if (/git\s+(?:add|commit|push)\b|npm\s+publish|docker\s+push|kubectl\s+apply|terraform\s+(?:apply|destroy)/i.test(workflowAndDocs)) throw new Error('Release contract contains unauthorized deployment or Git mutation commands');
    if (/(?:password|secret|token|private[_-]?key)\s*[:=]\s*["'](?!\$\{)[^"']+/i.test(workflowAndDocs)) throw new Error('Hard-coded credential-like value detected in CI/release files');
    if (!workflow.includes('API_PREFIX: /api/v1') || !workflow.includes('API_PORT: 4000') || !workflow.includes('APP_PORT: 3000')) throw new Error('Runtime boundary contract changed');
    if (!workflow.includes('SEARCH_REPOSITORY: memory') || !workflow.includes('NODE_ENV: test')) throw new Error('CI production-service isolation contract is missing');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = testStep63CiCdReleaseEngineering();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
