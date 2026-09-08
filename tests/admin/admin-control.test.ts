import { AdminService } from '../../apps/api/src/modules/admin/admin.service.ts';
import { InMemoryAdminRepository } from '../../apps/api/src/modules/admin/admin.repository.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { UserRole } from '../../packages/shared-types/src/index.ts';

export async function testAdminControlCenter(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const adminRepository = new InMemoryAdminRepository();
    const service = new AdminService(store, adminRepository);
    if (!service.hasPermission(UserRole.ADMIN, 'moderation.decide')) throw new Error('Admin moderation permission missing');
    if (service.hasPermission(UserRole.MODERATOR, 'sessions.revoke')) throw new Error('Moderator received excessive session permission');
    if ((await service.listUsers('ordinary-user', UserRole.USER)).success) throw new Error('Ordinary user accessed admin users');
    const users = await service.listUsers('admin-user', UserRole.ADMIN);
    if (!users.success || !users.data?.length) throw new Error('Authorized admin user inspection failed');
    const sessions = await service.revokeSession('ordinary-user', UserRole.USER, 'unknown-session', 'unauthorized');
    if (sessions.success) throw new Error('Unauthorized session mutation succeeded');
    const events = await adminRepository.listAuditEvents();
    if (events.some(event => /password|token|secret|private/i.test(JSON.stringify(event)))) throw new Error('Admin audit contained sensitive data');
    return { name: 'Step 35 Admin Control Center Authorization and Audit', passed: true };
  } catch (err: any) {
    return { name: 'Step 35 Admin Control Center Authorization and Audit', passed: false, error: err.message };
  }
}