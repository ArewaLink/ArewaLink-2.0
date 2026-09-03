import { UsersService } from '../../apps/api/src/modules/users/users.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { UserRole, AccountStatus, PrivacyVisibility } from '../../packages/shared-types/src/index.ts';

export async function testProfileRetrievalAndUpdate(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const service = new UsersService(store);

    // Test user: Amina Yusuf (seeded in store)
    const aminaId = 'a1111111-1111-4111-8111-111111111111';

    // 1. Get Profile
    const profileRes = await service.getProfile(aminaId);
    if (!profileRes.success || !('data' in profileRes)) {
      return { name: 'Profile Retrieval & Update', passed: false, error: 'Failed to retrieve profile' };
    }

    if (profileRes.data.fullName !== 'Amina Yusuf') {
      return { name: 'Profile Retrieval & Update', passed: false, error: 'Profile full name does not match seeded user' };
    }

    // 2. Update Profile Full Name & Bio
    const updateRes = await service.updateProfile(aminaId, {
      fullName: 'Amina Yusuf Barkindo',
      bio: 'Lead Principal Engineer in Kano & Kaduna tech ecosystem.',
      statusMessage: 'Building ArewaLink 2.0 🚀',
    });

    if (!updateRes.success || !('data' in updateRes)) {
      return { name: 'Profile Retrieval & Update', passed: false, error: 'Failed to update user profile' };
    }

    if (updateRes.data.fullName !== 'Amina Yusuf Barkindo') {
      return { name: 'Profile Retrieval & Update', passed: false, error: 'Updated full name was not reflected' };
    }

    // 3. Validation: Reject Empty Full Name
    const invalidNameRes = await service.updateProfile(aminaId, {
      fullName: '',
    });
    if (invalidNameRes.success) {
      return { name: 'Profile Retrieval & Update', passed: false, error: 'Validation should have rejected empty full name' };
    }

    // 4. Validation: Reject Overly Long Bio (> 300 chars)
    const longBio = 'A'.repeat(305);
    const invalidBioRes = await service.updateProfile(aminaId, {
      bio: longBio,
    });
    if (invalidBioRes.success) {
      return { name: 'Profile Retrieval & Update', passed: false, error: 'Validation should have rejected bio exceeding 300 characters' };
    }

    // 5. Non-existent user profile retrieval
    const nonExistentRes = await service.getProfile('non-existent-user-id');
    if (nonExistentRes.success) {
      return { name: 'Profile Retrieval & Update', passed: false, error: 'Non-existent user profile retrieval should return 404 error' };
    }

    return { name: 'Profile Retrieval & Update', passed: true };
  } catch (err: any) {
    return { name: 'Profile Retrieval & Update', passed: false, error: err.message };
  }
}
