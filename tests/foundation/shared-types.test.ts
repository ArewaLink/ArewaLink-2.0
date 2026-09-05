import {
  UserRole,
  ConversationType,
  MessageType,
  MessageStatus,
  PresenceStatus,
} from '../../packages/shared-types/src/enums.ts';
import { HealthController } from '../../apps/api/src/modules/health/health.controller.ts';

export function testSharedTypesAndHealth(): { name: string; passed: boolean; error?: string } {
  const testName = 'Shared Types & API Health Module';
  try {
    // Check enum values
    if (UserRole.ADMIN !== 'admin' || UserRole.SUPER_ADMIN !== 'super_admin') {
      throw new Error('UserRole enum mismatch');
    }
    if (ConversationType.DIRECT !== 'direct' || ConversationType.GROUP !== 'group') {
      throw new Error('ConversationType enum mismatch');
    }
    if (MessageType.TEXT !== 'text' || MessageStatus.DELIVERED !== 'delivered') {
      throw new Error('Message enums mismatch');
    }
    if (PresenceStatus.ONLINE !== 'online') {
      throw new Error('PresenceStatus enum mismatch');
    }

    // Check HealthController
    const controller = new HealthController();
    const health = controller.getHealth();
    if (!health.success || health.data.status !== 'ok') {
      throw new Error('Health controller returned non-ok status');
    }

    return { name: testName, passed: true };
  } catch (err: unknown) {
    return { name: testName, passed: false, error: err instanceof Error ? err.message : String(err) };
  }
}
