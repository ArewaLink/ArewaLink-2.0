import { UsersService } from '../../apps/api/src/modules/users/users.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { ThemePreference, LanguagePreference } from '../../packages/shared-types/src/index.ts';

export async function testAccountPreferencesAndSettings(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const service = new UsersService(store);

    const aminaId = 'a1111111-1111-4111-8111-111111111111';

    // 1. Get Account Settings
    const getRes = await service.getAccountSettings(aminaId);
    if (!getRes.success || !('data' in getRes)) {
      return { name: 'Account Preferences & Settings', passed: false, error: 'Failed to retrieve account settings' };
    }

    // 2. Update Theme & Language Preferences
    const updateRes = await service.updateAccountSettings(aminaId, {
      themePreference: ThemePreference.LIGHT,
      languagePreference: LanguagePreference.HAUSA,
      notificationsEnabled: false,
      autoDownloadMedia: false,
    });

    if (!updateRes.success || !('data' in updateRes)) {
      return { name: 'Account Preferences & Settings', passed: false, error: 'Failed to update account settings' };
    }

    if (updateRes.data.themePreference !== ThemePreference.LIGHT) {
      return { name: 'Account Preferences & Settings', passed: false, error: 'Theme preference was not persisted' };
    }

    if (updateRes.data.languagePreference !== LanguagePreference.HAUSA) {
      return { name: 'Account Preferences & Settings', passed: false, error: 'Language preference was not persisted' };
    }

    if (updateRes.data.notificationsEnabled !== false) {
      return { name: 'Account Preferences & Settings', passed: false, error: 'Notification toggle was not persisted' };
    }

    // 3. Validation: Reject Invalid Theme Preference
    const invalidThemeRes = await service.updateAccountSettings(aminaId, {
      themePreference: 'cyberpunk_neon' as any,
    });
    if (invalidThemeRes.success) {
      return { name: 'Account Preferences & Settings', passed: false, error: 'Validation should have rejected invalid theme enum' };
    }

    return { name: 'Account Preferences & Settings', passed: true };
  } catch (err: any) {
    return { name: 'Account Preferences & Settings', passed: false, error: err.message };
  }
}
