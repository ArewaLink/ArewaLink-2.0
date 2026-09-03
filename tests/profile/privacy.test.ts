import { UsersService } from '../../apps/api/src/modules/users/users.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { PrivacyVisibility } from '../../packages/shared-types/src/index.ts';

export async function testPrivacySettingsFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const service = new UsersService(store);

    const aminaId = 'a1111111-1111-4111-8111-111111111111';

    // 1. Retrieve Privacy Settings
    const getRes = await service.getPrivacySettings(aminaId);
    if (!getRes.success || !('data' in getRes)) {
      return { name: 'Privacy Settings Foundation', passed: false, error: 'Failed to retrieve privacy settings' };
    }

    if (getRes.data.phoneNumberVisibility !== PrivacyVisibility.CONTACTS) {
      return { name: 'Privacy Settings Foundation', passed: false, error: 'Default phone visibility should be CONTACTS' };
    }

    // 2. Update Privacy Controls (Set phone visibility to NOBODY, disable read receipts)
    const updateRes = await service.updatePrivacySettings(aminaId, {
      phoneNumberVisibility: PrivacyVisibility.NOBODY,
      lastSeenVisibility: PrivacyVisibility.CONTACTS,
      readReceiptsEnabled: false,
    });

    if (!updateRes.success || !('data' in updateRes)) {
      return { name: 'Privacy Settings Foundation', passed: false, error: 'Failed to update privacy settings' };
    }

    if (updateRes.data.phoneNumberVisibility !== PrivacyVisibility.NOBODY) {
      return { name: 'Privacy Settings Foundation', passed: false, error: 'Updated phone visibility was not saved' };
    }

    if (updateRes.data.readReceiptsEnabled !== false) {
      return { name: 'Privacy Settings Foundation', passed: false, error: 'Read receipts state was not updated' };
    }

    // 3. Validation: Reject Invalid Enum Option
    const invalidEnumRes = await service.updatePrivacySettings(aminaId, {
      phoneNumberVisibility: 'UNKNOWN_OPTION' as any,
    });
    if (invalidEnumRes.success) {
      return { name: 'Privacy Settings Foundation', passed: false, error: 'Validation should have rejected invalid privacy enum' };
    }

    return { name: 'Privacy Settings Foundation', passed: true };
  } catch (err: any) {
    return { name: 'Privacy Settings Foundation', passed: false, error: err.message };
  }
}
