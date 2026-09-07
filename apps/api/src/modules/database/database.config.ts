import { PoolConfig } from 'pg';
import { config as loadEnvironment } from 'dotenv';

loadEnvironment();

export interface DatabaseConfig {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
    ssl?: false | { rejectUnauthorized: boolean };
    min: number;
    max: number;
}

export function getDatabaseConfig(env: NodeJS.ProcessEnv = process.env): DatabaseConfig {
    if (typeof env.DB_PASSWORD !== 'string' || env.DB_PASSWORD.trim().length === 0) {
        throw new Error('DB_PASSWORD must be configured before PostgreSQL search is enabled');
    }

    const sslMode = env.DB_SSL_MODE || 'disable';
    if (!['disable', 'require', 'no-verify'].includes(sslMode)) {
        throw new Error('DB_SSL_MODE must be disable, require, or no-verify');
    }

    const port = Number(env.DB_PORT || 5432);
    const min = Number(env.DB_POOL_MIN || 2);
    const max = Number(env.DB_POOL_MAX || 20);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('DB_PORT must be a valid TCP port');
    }
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < 1 || min > max) {
        throw new Error('DB_POOL_MIN and DB_POOL_MAX must be valid pool bounds');
    }

    const ssl = sslMode === 'disable'
        ? false
        : { rejectUnauthorized: sslMode !== 'no-verify' };

    return {
        host: env.DB_HOST || 'localhost',
        port,
        database: env.DB_NAME || 'arewalink_v2_db',
        user: env.DB_USER || 'arewalink_app',
        password: env.DB_PASSWORD || '',
        ssl,
        min,
        max,
    };
}

export function toPoolConfig(config: DatabaseConfig): PoolConfig {
    return {
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.user,
        password: config.password,
        ssl: config.ssl,
        min: config.min,
        max: config.max,
    };
}
