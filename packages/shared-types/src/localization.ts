export type SupportedLanguage = 'en' | 'ha';
export type SupportedLocale = 'en-NG' | 'ha-NG';
export type TextDirection = 'ltr' | 'rtl';

export interface LanguageDefinition {
  language: SupportedLanguage;
  locale: SupportedLocale;
  label: string;
  nativeLabel: string;
  direction: TextDirection;
}

export interface LanguagePreferenceResponse {
  language: SupportedLanguage;
  locale: SupportedLocale;
}

export const SUPPORTED_LANGUAGES: readonly LanguageDefinition[] = [
  { language: 'en', locale: 'en-NG', label: 'English', nativeLabel: 'English', direction: 'ltr' },
  { language: 'ha', locale: 'ha-NG', label: 'Hausa', nativeLabel: 'Hausa', direction: 'ltr' },
] as const;

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return value === 'en' || value === 'ha';
}

export function localeForLanguage(language: SupportedLanguage): SupportedLocale {
  return language === 'ha' ? 'ha-NG' : 'en-NG';
}
