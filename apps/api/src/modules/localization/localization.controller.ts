import { AuthGuard } from '../auth/auth.guard.ts';
import { UsersService } from '../users/users.service.ts';
import { isSupportedLanguage, localeForLanguage, SUPPORTED_LANGUAGES, SupportedLanguage } from '../../../../../packages/shared-types/src/localization.ts';

export class LocalizationController {
  constructor(private readonly users = new UsersService()) {}

  listLanguages() {
    return { success: true, statusCode: 200, data: SUPPORTED_LANGUAGES, meta: this.meta() };
  }

  async getLanguage(authHeader: string | undefined) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const settings = await this.users.getAccountSettings(auth.user.userId);
    if (!settings.success || !settings.data) return settings;
    const language = isSupportedLanguage(settings.data.languagePreference) ? settings.data.languagePreference : 'en';
    return { success: true, statusCode: 200, data: { language, locale: localeForLanguage(language) }, meta: this.meta() };
  }

  async updateLanguage(authHeader: string | undefined, language: unknown) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    if (!isSupportedLanguage(language)) return { success: false, statusCode: 400, error: { code: 'INVALID_LANGUAGE', message: 'Unsupported language.' }, meta: this.meta() };
    const result = await this.users.updateAccountSettings(auth.user.userId, { languagePreference: language as SupportedLanguage as any });
    if (!result.success || !result.data) return result;
    return { success: true, statusCode: 200, data: { language, locale: localeForLanguage(language), settings: result.data }, meta: this.meta() };
  }

  private meta() { return { timestamp: new Date().toISOString(), requestId: `req_${Date.now().toString(36)}` }; }
}
