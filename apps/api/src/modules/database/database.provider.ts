import { Pool, QueryResultRow } from 'pg';
import { getDatabaseConfig, toPoolConfig } from './database.config.ts';

let pool: Pool | undefined;

export function getDatabasePool(): Pool {
    if (!pool) pool = new Pool(toPoolConfig(getDatabaseConfig()));
    return pool;
}

export async function queryDatabase<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values: readonly unknown[] = []
) {
    return getDatabasePool().query<T>(text, values);
}

export async function checkDatabaseConnection(): Promise<{ connected: boolean; database?: string; error?: string }> {
    try {
        const result = await queryDatabase<{ database: string }>('SELECT current_database() AS database');
        const database = result.rows[0]?.database;
        if (database !== 'arewalink_v2_db') {
            return { connected: false, database, error: 'Connected database is not arewalink_v2_db' };
        }
        return { connected: true, database };
    } catch (error: any) {
        return { connected: false, error: error?.message || 'Database connection failed' };
    }
}

export async function closeDatabasePool(): Promise<void> {
    if (pool) {
        await pool.end();
        pool = undefined;
    }
}
