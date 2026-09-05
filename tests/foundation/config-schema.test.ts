import { validateEnvironment } from '../../packages/config/src/env.schema.ts';
import { APP_CONSTANTS } from '../../packages/config/src/constants.ts';

export function testConfigValidation(): { name: string; passed: boolean; error?: string } {
  const testName = 'Configuration & Environment Schema Validation';
  try {
    const validEnv = {
      NODE_ENV: 'development',
      APP_PORT: '3000',
      DB_PORT: '5432',
      REDIS_PORT: '6379',
    };

    const result = validateEnvironment(validEnv);
    if (!result.isValid || result.errors.length > 0) {
      throw new Error(`Expected valid environment, got errors: ${result.errors.join(', ')}`);
    }

    if (result.config.APP_PORT !== 3000) {
      throw new Error(`Expected APP_PORT 3000, got ${result.config.APP_PORT}`);
    }

    // Test invalid port check
    const invalidResult = validateEnvironment({ APP_PORT: 'not_a_number' });
    if (invalidResult.isValid || invalidResult.errors.length === 0) {
      throw new Error('Expected invalid result for non-numeric port');
    }

    if (APP_CONSTANTS.NAME !== 'ArewaLink' || APP_CONSTANTS.VERSION !== '2.0.0') {
      throw new Error('App constants mismatch');
    }

    return { name: testName, passed: true };
  } catch (err: unknown) {
    return { name: testName, passed: false, error: err instanceof Error ? err.message : String(err) };
  }
}
