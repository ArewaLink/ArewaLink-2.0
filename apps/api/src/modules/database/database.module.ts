import { checkDatabaseConnection } from './database.provider.ts';

export class DatabaseModule {
    public static readonly moduleName = 'DatabaseModule';

    public static checkConnection() {
        return checkDatabaseConnection();
    }
}
