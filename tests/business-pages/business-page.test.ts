import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { BusinessPageService } from '../../apps/api/src/modules/business-pages/business-page.service.ts';
import { InMemoryBusinessPageRepository } from '../../apps/api/src/modules/business-pages/business-page.repository.ts';
import { InMemoryProfileIdentityRepository } from '../../apps/api/src/modules/profiles/profile.repository.ts';

export async function testBusinessPageFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();

    const profileRepo = new InMemoryProfileIdentityRepository();
    const pageRepo = new InMemoryBusinessPageRepository(store);
    const service = new BusinessPageService(store, pageRepo, profileRepo);

    const owner = 'f1111111-1111-4111-8111-111111111111';
    const viewer = 'f2222222-2222-4222-8222-222222222222';
    const contact = 'f3333333-3333-4333-8333-333333333333';
    const blocked = 'f4444444-4444-4444-8444-444444444444';

    store.createAccountWithProfile({
      id: owner,
      phoneNumber: '+2348000000001',
      email: 'owner@arewalink.ng',
      handle: 'owner_page',
      passwordHash: 'hash',
      passwordSalt: 'salt',
      status: 'active' as any,
      role: 'user' as any,
      isVerified: true,
      profile: {
        id: `profile_${owner}`,
        userId: owner,
        phoneNumber: '+2348000000001',
        email: 'owner@arewalink.ng',
        handle: 'owner_page',
        fullName: 'Owner Page',
        avatarUrl: '',
        bio: 'Business owner profile',
        statusMessage: 'Open for business',
        role: 'user' as any,
        isVerified: true,
        privacy: {
          phoneNumberVisibility: 'everyone',
          lastSeenVisibility: 'everyone',
          onlineStatusVisibility: 'everyone',
          profilePhotoVisibility: 'everyone',
          whoCanAddToGroups: 'everyone',
          whoCanCallMe: 'everyone',
          readReceiptsEnabled: true,
        } as any,
        settings: {
          themePreference: 'dark',
          languagePreference: 'en',
          notificationsEnabled: true,
          notificationSounds: true,
          messagePreviews: true,
          callNotifications: true,
          autoDownloadMedia: true,
        } as any,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });

    [viewer, contact, blocked].forEach((id, index) => {
      store.createAccountWithProfile({
        id,
        phoneNumber: `+23480000000${index + 2}`,
        email: `viewer${index}@arewalink.ng`,
        handle: `viewer_${index}`,
        passwordHash: 'hash',
        passwordSalt: 'salt',
        status: 'active' as any,
        role: 'user' as any,
        isVerified: true,
        profile: {
          id: `profile_${id}`,
          userId: id,
          phoneNumber: `+23480000000${index + 2}`,
          email: `viewer${index}@arewalink.ng`,
          handle: `viewer_${index}`,
          fullName: `Viewer ${index}`,
          avatarUrl: '',
          bio: 'Viewer profile',
          statusMessage: 'Hi',
          role: 'user' as any,
          isVerified: true,
          privacy: {
            phoneNumberVisibility: 'everyone',
            lastSeenVisibility: 'everyone',
            onlineStatusVisibility: 'everyone',
            profilePhotoVisibility: 'everyone',
            whoCanAddToGroups: 'everyone',
            whoCanCallMe: 'everyone',
            readReceiptsEnabled: true,
          } as any,
          settings: {
            themePreference: 'dark',
            languagePreference: 'en',
            notificationsEnabled: true,
            notificationSounds: true,
            messagePreviews: true,
            callNotifications: true,
            autoDownloadMedia: true,
          } as any,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      });
    });

    await profileRepo.saveBusiness({
      id: 'business-1',
      accountId: owner,
      businessName: 'Aso Market Hub',
      description: 'Marketplace and services',
      industry: 'retail',
      location: 'Abuja',
      visibility: 'public',
      verificationState: 'verified',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const page = await service.createPage(owner, {
      slug: 'aso-market-hub',
      displayName: 'Aso Market Hub',
      tagline: 'Wholesale essentials and services',
      description: 'Trusted retail and service hub',
      category: 'retail',
      location: 'Abuja',
      visibility: 'public',
    });
    if (!page.success || !page.data?.id) throw new Error('Business page creation failed');

    const publicView = await service.getPageForViewer(viewer, owner);
    if (!publicView.success || !publicView.data) throw new Error('Public page was not visible');

    const contactsOnly = await service.updatePage(owner, page.data.id, { visibility: 'contacts' });
    if (!contactsOnly.success) throw new Error('Visibility change failed');

    const rel = store.createRelationshipRequest(contact, owner);
    if (!rel.success || !rel.relationship?.id) throw new Error('Relationship required for contacts visibility failed');
    store.acceptRelationship(rel.relationship.id, owner);

    const contactsView = await service.getPageForViewer(contact, owner);
    if (!contactsView.success || !contactsView.data) throw new Error('Contacts-only page not visible to accepted contact');

    const blockedResult = await service.getPageForViewer(blocked, owner);
    if (blockedResult.success) throw new Error('Blocked viewer could access page');

    store.blockUser(blocked, owner);
    const blockedAfter = await service.getPageForViewer(blocked, owner);
    if (blockedAfter.success) throw new Error('Block restriction failed');

    const item = await service.createCatalogItem(owner, page.data.id, {
      title: 'Premium Packaging Kit',
      description: 'Ready to ship',
      category: 'packaging',
      priceCurrency: 'NGN',
      priceAmount: 25000,
      unitLabel: 'kit',
      tags: ['packaging', 'retail'],
      status: 'draft',
      visibility: 'public',
    });
    if (!item.success || !item.data?.id) throw new Error('Catalog item creation failed');

    const publishedItem = await service.publishCatalogItem(owner, page.data.id, item.data.id);
    if (!publishedItem.success || publishedItem.data?.status !== 'published') throw new Error('Catalog publication lifecycle failed');

    const serviceProfile = await service.createServiceProfile(owner, page.data.id, {
      name: 'Business Setup Consultation',
      description: 'Startup advisory for retail operations',
      category: 'consulting',
      basePrice: 50000,
      priceCurrency: 'NGN',
      durationMinutes: 60,
      serviceArea: 'Abuja',
      status: 'draft',
      visibility: 'public',
    });
    if (!serviceProfile.success || !serviceProfile.data?.id) throw new Error('Service profile creation failed');

    const publishedService = await service.publishServiceProfile(owner, page.data.id, serviceProfile.data.id);
    if (!publishedService.success || publishedService.data?.status !== 'published') throw new Error('Service publication lifecycle failed');

    const unauthorized = await service.updatePage(viewer, page.data.id, { tagline: 'bad actor' });
    if (unauthorized.success) throw new Error('Unauthorized update succeeded');

    const publicAgain = await service.updatePage(owner, page.data.id, { visibility: 'public' });
    if (!publicAgain.success) throw new Error('Page visibility restoration failed');

    const pageList = await service.listPages(viewer, { limit: 10, offset: 0 });
    if (!pageList.success || pageList.data?.results.length === 0) throw new Error('Page listing failed');

    return { name: 'Step 39 Business Pages, Catalogs & Service Profiles', passed: true };
  } catch (err: any) {
    return { name: 'Step 39 Business Pages, Catalogs & Service Profiles', passed: false, error: err.message };
  }
}
