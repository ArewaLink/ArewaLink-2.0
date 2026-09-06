import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { StatusService } from '../../apps/api/src/modules/status/status.service.ts';
import { StatusType, StatusVisibility, StatusLifecycle } from '../../packages/shared-types/src/index.ts';

export async function testStatusFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 13: Status / Stories privacy, lifecycle, views and reactions';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const service = new StatusService(store);
    service.stopExpirationWorker();

    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const viewerId = 'a2222222-2222-4222-8222-222222222222';
    const blockedId = 'a3333333-3333-4333-8333-333333333333';

    const created = service.createStatus(ownerId, {
      type: StatusType.TEXT,
      content: 'Sannu from ArewaLink Stories',
      visibility: StatusVisibility.EVERYONE,
    });
    if (!created.success || !created.status || created.status.lifecycle !== StatusLifecycle.ACTIVE) {
      return { name, passed: false, error: 'Authenticated owner could not create an active status' };
    }

    const visible = service.getStatusById(created.status.id, viewerId);
    if (!visible.success) return { name, passed: false, error: 'Public status was not visible to an authorized viewer' };

    const firstView = service.recordStatusView(created.status.id, viewerId);
    const duplicateView = service.recordStatusView(created.status.id, viewerId);
    if (!firstView.success || !firstView.isNewView || duplicateView.isNewView) {
      return { name, passed: false, error: 'Status view deduplication failed' };
    }

    const reaction = service.addStatusReaction(created.status.id, viewerId, '❤️');
    if (!reaction.success) return { name, passed: false, error: 'Authorized status reaction failed' };

    store.blockUser(ownerId, blockedId);
    const blockedStatus = service.getStatusById(created.status.id, blockedId);
    if (blockedStatus.success) return { name, passed: false, error: 'Blocked viewer accessed status' };

    const unauthorizedDelete = service.deleteStatus(created.status.id, viewerId);
    if (unauthorizedDelete.success) return { name, passed: false, error: 'Non-owner deleted status' };

    const internalStatus = (store as any).statuses.get(created.status.id);
    internalStatus.expiresAt = new Date(Date.now() - 1).toISOString();
    service.sweepExpiredStatuses();
    const expired = service.getStatusById(created.status.id, viewerId);
    if (expired.success || internalStatus.lifecycle !== StatusLifecycle.EXPIRED) {
      return { name, passed: false, error: 'Expired status remained available' };
    }

    service.stopExpirationWorker();
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}
