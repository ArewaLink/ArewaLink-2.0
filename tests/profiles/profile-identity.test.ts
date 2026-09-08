import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { InMemoryProfileIdentityRepository } from '../../apps/api/src/modules/profiles/profile.repository.ts';
import { ProfileIdentityService } from '../../apps/api/src/modules/profiles/profile.service.ts';
import { UserRole } from '../../packages/shared-types/src/index.ts';

export async function testProfileIdentityFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const repository = new InMemoryProfileIdentityRepository();
    const service = new ProfileIdentityService(store, repository);
    const accountId = 'a1111111-1111-4111-8111-111111111111';
    const otherId = 'c3333333-3333-4333-8333-333333333333';
    const professional = await service.saveProfessional(accountId, { headline: 'Builder', occupation: 'Engineer', skills: ['typescript'], visibility: 'public' });
    if (!professional.success || professional.data?.accountId !== accountId) throw new Error('Professional profile creation failed');
    const vendor = await service.saveVendor(accountId, { displayName: 'Arewa Workshop', category: 'services', visibility: 'contacts' });
    if (!vendor.success) throw new Error('Vendor profile creation failed');
    const business = await service.saveBusiness(accountId, { businessName: 'Arewa Labs', industry: 'technology', visibility: 'private' });
    if (!business.success) throw new Error('Business profile creation failed');
    const publicBundle = await service.getPublicBundle(otherId, accountId);
    if (!publicBundle.success || publicBundle.data?.professional === undefined || publicBundle.data?.vendor !== undefined || publicBundle.data?.business !== undefined) throw new Error('Profile visibility enforcement failed');
    if ((await service.setVerification(accountId, 'professional', 'verified', UserRole.USER)).success) throw new Error('Unprivileged verification succeeded');
    if (!(await service.setVerification(accountId, 'professional', 'verified', UserRole.ADMIN)).success) throw new Error('Privileged verification failed');
    const own = await service.getOwnBundle(accountId);
    if (!own.success || own.data?.completion.professional !== 75 || own.data?.completion.vendor !== 50) throw new Error('Profile completion calculation failed');
    if ((await service.saveVendor(otherId, { displayName: '' })).success) throw new Error('Invalid vendor ownership payload accepted');
    return { name: 'Step 36 Profile Identity Foundation', passed: true };
  } catch (err: any) {
    return { name: 'Step 36 Profile Identity Foundation', passed: false, error: err.message };
  }
}