import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { StatusService } from '../../apps/api/src/modules/status/status.service.ts';
import { StatusType, StatusVisibility } from '../../packages/shared-types/src/index.ts';

export async function testStatusAudienceControls(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 19: Status audience controls, snapshots, authorization and lifecycle';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const service = new StatusService(store);
    service.stopExpirationWorker();

    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const contactId = 'a2222222-2222-4222-8222-222222222222';
    const blockedId = 'a6666666-6666-4666-8666-666666666666';
    const outsiderId = 'a4444444-4444-4444-8444-444444444444';

    const publicStatus = service.createStatus(ownerId, { type: StatusType.TEXT, content: 'public', visibility: StatusVisibility.EVERYONE });
    if (!publicStatus.status || !service.getStatusById(publicStatus.status.id, outsiderId).success) throw new Error('Public status was not viewable');

    const contactsStatus = service.createStatus(ownerId, { type: StatusType.TEXT, content: 'contacts', visibility: StatusVisibility.MY_CONNECTIONS });
    if (!contactsStatus.status || !service.getStatusById(contactsStatus.status.id, contactId).success) throw new Error('Accepted contact could not view contacts status');
    if (service.getStatusById(contactsStatus.status.id, outsiderId).success) throw new Error('Unrelated account viewed contacts status');
    if (service.getStatusById(contactsStatus.status.id, contactId).status?.allowedUserIds) throw new Error('Audience snapshot leaked to viewer');

    const customStatus = service.createStatus(ownerId, { type: StatusType.TEXT, content: 'custom', visibility: StatusVisibility.CUSTOM, allowedUserIds: [contactId], excludedUserIds: [blockedId] });
    if (!customStatus.status || !service.getStatusById(customStatus.status.id, contactId).success) throw new Error('Included custom audience account was denied');
    if (service.getStatusById(customStatus.status.id, outsiderId).success) throw new Error('Non-included custom audience account viewed status');
    if (service.getStatusById(customStatus.status.id, blockedId).success) throw new Error('Excluded custom audience account viewed status');
    if (!service.getStatusById(customStatus.status.id, ownerId).status?.audienceSnapshotAt) throw new Error('Audience snapshot timestamp was not recorded');

    store.blockUser(ownerId, contactId);
    if (service.getStatusById(customStatus.status.id, contactId).success) throw new Error('Blocked account viewed status through custom audience');
    const unauthorizedView = service.recordStatusView(customStatus.status.id, outsiderId);
    if (unauthorizedView.success) throw new Error('Unauthorized viewer created a view');
    const authorizedView = service.recordStatusView(publicStatus.status.id, outsiderId);
    if (!authorizedView.success || !authorizedView.isNewView) throw new Error('Authorized viewer could not create a view');
    const duplicateView = service.recordStatusView(publicStatus.status.id, outsiderId);
    if (!duplicateView.success || duplicateView.isNewView) throw new Error('Duplicate view semantics changed');

    const internalStatus = (store as any).statuses.get(publicStatus.status.id);
    internalStatus.expiresAt = new Date(Date.now() - 1).toISOString();
    service.sweepExpiredStatuses();
    const expiredView = service.recordStatusView(publicStatus.status.id, contactId);
    if (expiredView.success || expiredView.isNewView) throw new Error('Expired status accepted a view');

    const deleted = service.deleteStatus(customStatus.status.id, ownerId);
    if (!deleted.success || service.getStatusById(customStatus.status.id, ownerId).success) throw new Error('Deleted status remained accessible');

    const group = store.createGroupConversation(outsiderId, { title: 'Status Test Group', memberUserIds: [] });
    if (!group.conversation) throw new Error('Group fixture could not be created');
    if (service.getStatusById(contactsStatus.status.id, outsiderId).success) throw new Error('Community membership granted status access');

    service.stopExpirationWorker();
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/status-audience.test.ts')) {
  testStatusAudienceControls().then((result) => {
    console.log(result);
    if (!result.passed) process.exitCode = 1;
  });
}
