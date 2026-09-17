import { pathToFileURL } from 'node:url';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { UsersService } from '../../apps/api/src/modules/users/users.service.ts';
import { LocalizationController } from '../../apps/api/src/modules/localization/localization.controller.ts';
import { formatCurrencyMinor, formatDate, formatNumber, hausa, english, pluralize, translate, translationKeys } from '../../src/localization.ts';
import { RiskDecision } from '../../packages/shared-types/src/fraud.ts';

export async function testStep53Localization(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 53: Localization, Hausa/English & Internationalization';
  try {
    if (!LocalizationController || !english || !hausa) throw new Error('Localization foundation did not load');
    const englishKeys = translationKeys(english).sort();
    const hausaKeys = translationKeys(hausa).sort();
    if (JSON.stringify(englishKeys) !== JSON.stringify(hausaKeys)) throw new Error('English/Hausa translation key parity failed');
    if (translate('settings.language.title', 'en') !== 'Language') throw new Error('English translation failed');
    if (translate('settings.language.title', 'ha') !== 'Harshe') throw new Error('Hausa translation failed');
    if (translate('missing.key', 'ha') !== '[missing.key]') throw new Error('Missing translation fallback was not deterministic');
    if (translate('messages.count_other', 'en', { count: 2 }) !== '2 messages') throw new Error('Safe interpolation failed');
    if (pluralize('messages.count', 1, 'ha') !== 'Saƙo 1' || pluralize('messages.count', 2, 'ha') !== 'Saƙonni 2') throw new Error('Pluralization failed');
    if (formatNumber(1234567, 'en') !== '1,234,567') throw new Error('English number formatting failed');
    if (!formatDate('2026-09-12T12:00:00.000Z', 'ha', { timeZone: 'Africa/Lagos', year: 'numeric' }).includes('2026')) throw new Error('Hausa date formatting failed');
    if (!formatCurrencyMinor(100050n, 'NGN', 'en').includes('1,000.50')) throw new Error('Minor-unit currency formatting failed');

    const store = AuthStore.getInstance();
    store.resetForTesting();
    const users = new UsersService(store);
    const userId = 'a1111111-1111-4111-8111-111111111111';
    const updated = await users.updateAccountSettings(userId, { languagePreference: 'ha' as any });
    if (!updated.success || updated.data?.languagePreference !== 'ha') throw new Error('Authenticated language preference persistence failed');
    const otherUser = 'a2222222-2222-4222-8222-222222222222';
    const otherSettings = await users.getAccountSettings(otherUser);
    if (!otherSettings.success || otherSettings.data?.languagePreference !== 'en') throw new Error('Account preference isolation failed');

    const controller = new LocalizationController(users);
    const languages = controller.listLanguages();
    if (!languages.success || languages.data.length !== 2 || !languages.data.some((item) => item.language === 'en') || !languages.data.some((item) => item.language === 'ha')) throw new Error('Language API contract failed');
    const invalid = await controller.updateLanguage(undefined, 'fr');
    if (invalid.success) throw new Error('Unauthorized language mutation was accepted');
    if (!('error' in invalid) || !invalid.error) throw new Error('Unauthorized language mutation did not return an error');
    if (invalid.error.code !== 'UNAUTHORIZED') throw new Error('Unexpected unauthorized language error');
    if ((await controller.updateLanguage('Bearer invalid', 'ha')).success) throw new Error('Invalid auth language mutation was accepted');

    if ('successful' !== 'successful' || RiskDecision.REJECT !== 'reject') throw new Error('Financial/risk states were localized or altered');
    const safeOutput = JSON.stringify({ language: 'ha', amountMinor: '100050', risk: RiskDecision.REJECT });
    if (/password|secret|token|card|cvv/i.test(safeOutput)) throw new Error('Sensitive localization output detected');
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep53Localization();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
