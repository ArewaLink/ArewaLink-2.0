/**
 * Environment Configuration Validator and Sanitizer
 */

export interface AppEnvConfig {
  NODE_ENV: 'development' | 'production' | 'test';
  APP_ENV: 'local' | 'development' | 'staging' | 'production';
  APP_NAME: string;
  APP_VERSION: string;
  APP_PORT: number;
  APP_HOST: string;
  APP_URL: string;
  API_PREFIX: string;
  DB_HOST: string;
  DB_PORT: number;
  DB_NAME: string;
  DB_USER: string;
  DB_PASSWORD: string;
  DB_SSL_MODE: 'disable' | 'require' | 'no-verify';
  DB_POOL_MIN: number;
  DB_POOL_MAX: number;
  SEARCH_REPOSITORY: 'memory' | 'postgres';
  REDIS_HOST: string;
  REDIS_PORT: number;
  JWT_EXPIRATION: string;
}

export function validateEnvironment(env: Record<string, string | undefined>): {
  isValid: boolean;
  errors: string[];
  config: Partial<AppEnvConfig>;
} {
  const errors: string[] = [];

  const nodeEnv = (env.NODE_ENV || 'development') as AppEnvConfig['NODE_ENV'];
  const appPort = parseInt(env.APP_PORT || '3000', 10);
  const dbPort = parseInt(env.DB_PORT || '5432', 10);
  const redisPort = parseInt(env.REDIS_PORT || '6379', 10);
  const dbPoolMin = parseInt(env.DB_POOL_MIN || '2', 10);
  const dbPoolMax = parseInt(env.DB_POOL_MAX || '20', 10);

  if (isNaN(appPort)) errors.push('APP_PORT must be a valid integer.');
  if (isNaN(dbPort)) errors.push('DB_PORT must be a valid integer.');
  if (isNaN(redisPort)) errors.push('REDIS_PORT must be a valid integer.');
  if (isNaN(dbPoolMin) || dbPoolMin < 0) errors.push('DB_POOL_MIN must be a non-negative integer.');
  if (isNaN(dbPoolMax) || dbPoolMax < 1) errors.push('DB_POOL_MAX must be a positive integer.');
  if (dbPoolMin > dbPoolMax) errors.push('DB_POOL_MIN cannot exceed DB_POOL_MAX.');
  if (env.SEARCH_REPOSITORY === 'postgres' && !env.DB_PASSWORD?.trim()) {
    errors.push('DB_PASSWORD is required when SEARCH_REPOSITORY=postgres.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    config: {
      NODE_ENV: nodeEnv,
      APP_ENV: (env.APP_ENV || 'local') as AppEnvConfig['APP_ENV'],
      APP_NAME: env.APP_NAME || 'ArewaLink',
      APP_VERSION: env.APP_VERSION || '2.0.0',
      APP_PORT: appPort,
      APP_HOST: env.APP_HOST || '0.0.0.0',
      APP_URL: env.APP_URL || 'http://localhost:3000',
      API_PREFIX: env.API_PREFIX || '/api/v1',
      DB_HOST: env.DB_HOST || 'localhost',
      DB_PORT: dbPort,
      DB_NAME: env.DB_NAME || 'arewalink_v2_db',
      DB_USER: env.DB_USER || 'arewalink_app',
      DB_PASSWORD: env.DB_PASSWORD || '',
      DB_SSL_MODE: (env.DB_SSL_MODE || 'disable') as AppEnvConfig['DB_SSL_MODE'],
      DB_POOL_MIN: dbPoolMin,
      DB_POOL_MAX: dbPoolMax,
      SEARCH_REPOSITORY: (env.SEARCH_REPOSITORY || 'memory') as AppEnvConfig['SEARCH_REPOSITORY'],
      REDIS_HOST: env.REDIS_HOST || 'localhost',
      REDIS_PORT: redisPort,
      JWT_EXPIRATION: env.JWT_EXPIRATION || '15m',
    },
  };
}
