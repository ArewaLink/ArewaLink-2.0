import { Pool } from 'pg';
import {
  NotificationChannel,
  NotificationFrequency,
  NotificationPreferences,
  UpdateNotificationPreferencesDTO,
} from '../../../../../packages/shared-types/src/index.ts';
import { getDatabasePool } from '../database/database.provider.ts';
import { AuthStore } from '../auth/auth.store.ts';

export interface NotificationPreferencesRepository {
  findByUserId(userId: string): Promise<NotificationPreferences | undefined>;
  createDefaultForUser(userId: string): Promise<NotificationPreferences>;
  update(userId: string, patch: UpdateNotificationPreferencesDTO): Promise<NotificationPreferences>;
}

interface NotificationPreferencesRow {
  user_id: string;
  messages: boolean;
  groups: boolean;
  calls: boolean;
  mentions: boolean;
  connections: boolean;
  reactions: boolean;
  security: boolean;
  sound: boolean;
  vibration: boolean;
  message_previews: boolean;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  quiet_hours_timezone: string;
  frequency: NotificationFrequency;
  delivery_channels: Partial<Record<NotificationChannel, boolean>> | string | null;
  updated_at: Date | string | null;
}

const defaultDeliveryChannels: Record<NotificationChannel, boolean> = {
  [NotificationChannel.IN_APP]: true,
  [NotificationChannel.PUSH]: true,
  [NotificationChannel.EMAIL]: false,
  [NotificationChannel.SMS]: false,
};

const selectPreferences = `
  SELECT user_id, messages, groups, calls, mentions, connections, reactions, security,
         sound, vibration, message_previews, quiet_hours_enabled, quiet_hours_start,
         quiet_hours_end, quiet_hours_timezone, frequency, delivery_channels, updated_at
  FROM notification_preferences
`;
const returningPreferences = `
  user_id, messages, groups, calls, mentions, connections, reactions, security,
  sound, vibration, message_previews, quiet_hours_enabled, quiet_hours_start,
  quiet_hours_end, quiet_hours_timezone, frequency, delivery_channels, updated_at
`;

function normalizeDeliveryChannels(
  rawChannels?: Partial<Record<NotificationChannel, boolean>> | string | null,
): Partial<Record<NotificationChannel, boolean>> {
  const baseChannels = { ...defaultDeliveryChannels };

  if (!rawChannels) return baseChannels;

  if (typeof rawChannels === 'string') {
    try {
      return { ...baseChannels, ...(JSON.parse(rawChannels) ?? {}) };
    } catch {
      return baseChannels;
    }
  }

  return { ...baseChannels, ...rawChannels };
}

function toNotFoundError(message = 'NOTIFICATION_PREFERENCES_USER_NOT_FOUND'): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode: 404 });
}

export class PostgresNotificationPreferencesRepository implements NotificationPreferencesRepository {
  constructor(private readonly pool: Pool = getDatabasePool()) {}

  async findByUserId(userId: string): Promise<NotificationPreferences | undefined> {
    try {
      const result = await this.pool.query<NotificationPreferencesRow>(
        `${selectPreferences} WHERE user_id = $1::uuid`,
        [userId],
      );
      return result.rows[0] ? this.mapRow(result.rows[0]) : undefined;
    } catch (error) {
      throw this.translateDatabaseError('read', error);
    }
  }

  async createDefaultForUser(userId: string): Promise<NotificationPreferences> {
    try {
      await this.pool.query(
        `INSERT INTO notification_preferences (
          user_id, messages, groups, calls, mentions, connections, reactions, security,
          sound, vibration, message_previews, quiet_hours_enabled, quiet_hours_start,
          quiet_hours_end, quiet_hours_timezone, frequency, delivery_channels, updated_at
        ) VALUES (
          $1::uuid, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE,
          TRUE, TRUE, TRUE, FALSE, '22:00', '07:00', 'Africa/Lagos', 'immediate',
          '{"in_app":true,"push":true,"email":false,"sms":false}'::jsonb,
          CURRENT_TIMESTAMP
        ) ON CONFLICT (user_id) DO NOTHING`,
        [userId],
      );

      const preferences = await this.findByUserId(userId);
      if (!preferences) {
        throw toNotFoundError();
      }
      return preferences;
    } catch (error) {
      if (error instanceof Error && 'statusCode' in error && (error as Error & { statusCode?: number }).statusCode === 404) {
        throw error;
      }

      if (this.isForeignKeyViolation(error)) {
        throw toNotFoundError();
      }

      throw this.translateDatabaseError('create', error);
    }
  }

  async update(userId: string, patch: UpdateNotificationPreferencesDTO): Promise<NotificationPreferences> {
    try {
      const existing = await this.findByUserId(userId);
      if (!existing) {
        await this.createDefaultForUser(userId);
      }

      const current = (await this.findByUserId(userId)) ?? existing ?? this.defaultPreferences(userId);
      const mergedChannels = {
        ...normalizeDeliveryChannels(current.deliveryChannels),
        ...(patch.deliveryChannels ?? {}),
      };

      const values: unknown[] = [];
      const assignments: string[] = [];
      const add = (column: string, value: unknown) => {
        values.push(value);
        assignments.push(`${column} = $${values.length}`);
      };

      const booleanFields: Array<[keyof UpdateNotificationPreferencesDTO, string]> = [
        ['messages', 'messages'],
        ['groups', 'groups'],
        ['calls', 'calls'],
        ['mentions', 'mentions'],
        ['connections', 'connections'],
        ['reactions', 'reactions'],
        ['sound', 'sound'],
        ['vibration', 'vibration'],
        ['messagePreviews', 'message_previews'],
        ['quietHoursEnabled', 'quiet_hours_enabled'],
      ];

      for (const [field, column] of booleanFields) {
        const value = patch[field];
        if (value !== undefined) add(column, Boolean(value));
      }

      if (patch.quietHoursStart !== undefined) add('quiet_hours_start', patch.quietHoursStart);
      if (patch.quietHoursEnd !== undefined) add('quiet_hours_end', patch.quietHoursEnd);
      if (patch.quietHoursTimezone !== undefined) add('quiet_hours_timezone', patch.quietHoursTimezone);
      if (patch.frequency !== undefined) add('frequency', patch.frequency);
      if (patch.deliveryChannels !== undefined) add('delivery_channels', JSON.stringify(mergedChannels));

      add('security', true);
      assignments.push('updated_at = CURRENT_TIMESTAMP');
      values.push(userId);

      const result = await this.pool.query<NotificationPreferencesRow>(
        `UPDATE notification_preferences SET ${assignments.join(', ')} WHERE user_id = $${values.length} RETURNING ${returningPreferences}`,
        values,
      );

      const row = result.rows[0];
      if (!row) {
        throw toNotFoundError();
      }

      return this.mapRow(row);
    } catch (error) {
      if (error instanceof Error && 'statusCode' in error && (error as Error & { statusCode?: number }).statusCode === 404) {
        throw error;
      }

      if (this.isForeignKeyViolation(error)) {
        throw toNotFoundError();
      }

      throw this.translateDatabaseError('update', error);
    }
  }

  private defaultPreferences(userId: string): NotificationPreferences {
    return {
      userId,
      messages: true,
      groups: true,
      calls: true,
      mentions: true,
      connections: true,
      reactions: true,
      security: true,
      sound: true,
      vibration: true,
      messagePreviews: true,
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      quietHoursTimezone: 'Africa/Lagos',
      frequency: NotificationFrequency.IMMEDIATE,
      deliveryChannels: { ...defaultDeliveryChannels },
      updatedAt: new Date().toISOString(),
    };
  }

  private mapRow(row: NotificationPreferencesRow): NotificationPreferences {
    return {
      userId: row.user_id,
      messages: row.messages,
      groups: row.groups,
      calls: row.calls,
      mentions: row.mentions,
      connections: row.connections,
      reactions: row.reactions,
      security: row.security ?? true,
      sound: row.sound,
      vibration: row.vibration,
      messagePreviews: row.message_previews,
      quietHoursEnabled: row.quiet_hours_enabled,
      quietHoursStart: row.quiet_hours_start || '22:00',
      quietHoursEnd: row.quiet_hours_end || '07:00',
      quietHoursTimezone: row.quiet_hours_timezone || 'Africa/Lagos',
      frequency: row.frequency || NotificationFrequency.IMMEDIATE,
      deliveryChannels: normalizeDeliveryChannels(row.delivery_channels),
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
    };
  }

  private isForeignKeyViolation(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const code = (error as { code?: string }).code;
    return code === '23503';
  }

  private translateDatabaseError(operation: 'read' | 'create' | 'update', error: unknown): Error {
    if (error instanceof Error && 'statusCode' in error) {
      return error;
    }

    const message = error instanceof Error ? error.message : 'Database error';
    const translated = Object.assign(new Error(`NOTIFICATION_PREFERENCES_${operation.toUpperCase()}_FAILED: ${message}`), {
      statusCode: 500,
      code: 'DATABASE_ERROR',
    });
    return translated;
  }
}

export class AuthStoreNotificationPreferencesRepository implements NotificationPreferencesRepository {
  constructor(private readonly store: AuthStore) {}

  async findByUserId(userId: string): Promise<NotificationPreferences | undefined> {
    if (!this.store.findAccountById(userId)) return undefined;
    return this.store.getNotificationPreferences(userId);
  }

  async createDefaultForUser(userId: string): Promise<NotificationPreferences> {
    const preferences = await this.findByUserId(userId);
    if (!preferences) {
      throw toNotFoundError();
    }
    return preferences;
  }

  async update(userId: string, patch: UpdateNotificationPreferencesDTO): Promise<NotificationPreferences> {
    if (!this.store.findAccountById(userId)) {
      throw toNotFoundError();
    }
    return this.store.updateNotificationPreferences(userId, patch);
  }
}
