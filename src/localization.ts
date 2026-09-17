import type { SupportedLanguage, SupportedLocale } from '../packages/shared-types/src/localization.ts';
import { isSupportedLanguage, localeForLanguage } from '../packages/shared-types/src/localization.ts';

export const english = {
  common: { actions: { save: 'Save', cancel: 'Cancel', continue: 'Continue', retry: 'Retry' }, status: { loading: 'Loading...', error: 'Something went wrong' } },
  auth: { login: { title: 'Sign in to ArewaLink', email: 'Email or phone number', password: 'Password' } },
  settings: { language: { title: 'Language', english: 'English', hausa: 'Hausa', updated: 'Language updated' } },
  messages: { empty: 'No messages yet', loading: 'Loading messages...', count_one: '{{count}} message', count_other: '{{count}} messages' },
  product: { message: 'Message', conversation: 'Conversation', community: 'Community', channel: 'Channel', profile: 'Profile', settings: 'Settings', privacy: 'Privacy', notification: 'Notification', language: 'Language', account: 'Account', search: 'Search', report: 'Report', block: 'Block', call: 'Call', media: 'Media', business: 'Business', payment: 'Payment' },
} as const;

export const hausa = {
  common: { actions: { save: 'Ajiye', cancel: 'Soke', continue: 'Ci gaba', retry: 'Sake gwadawa' }, status: { loading: 'Ana lodawa...', error: 'An sami matsala' } },
  auth: { login: { title: 'Shiga ArewaLink', email: 'Imel ko lambar waya', password: 'Kalmar sirri' } },
  settings: { language: { title: 'Harshe', english: 'Turanci', hausa: 'Hausa', updated: 'An sabunta harshe' } },
  messages: { empty: 'Babu saƙonni tukuna', loading: 'Ana lodin saƙonni...', count_one: 'Saƙo {{count}}', count_other: 'Saƙonni {{count}}' },
  product: { message: 'Saƙo', conversation: 'Tattaunawa', community: 'Al’umma', channel: 'Tashar sadarwa', profile: 'Bayanan mutum', settings: 'Saituna', privacy: 'Sirri', notification: 'Sanarwa', language: 'Harshe', account: 'Asusu', search: 'Bincike', report: 'Rahoto', block: 'Toshe', call: 'Kira', media: 'Kafafen watsa labarai', business: 'Kasuwanci', payment: 'Biya' },
} as const;

type Catalog = typeof english | typeof hausa;
export type TranslationKey = 'common.actions.save' | 'common.actions.cancel' | 'common.actions.continue' | 'common.actions.retry' | 'common.status.loading' | 'common.status.error' | 'auth.login.title' | 'auth.login.email' | 'auth.login.password' | 'settings.language.title' | 'settings.language.english' | 'settings.language.hausa' | 'settings.language.updated' | 'messages.empty' | 'messages.loading' | 'messages.count_one' | 'messages.count_other' | 'product.message' | 'product.conversation' | 'product.community' | 'product.channel' | 'product.profile' | 'product.settings' | 'product.privacy' | 'product.notification' | 'product.language' | 'product.account' | 'product.search' | 'product.report' | 'product.block' | 'product.call' | 'product.media' | 'product.business' | 'product.payment';

const catalogs: Record<SupportedLanguage, Catalog> = { en: english, ha: hausa };

function resolve(catalog: Catalog, key: string): string | undefined {
  return key.split('.').reduce<unknown>((value, segment) => value && typeof value === 'object' ? (value as Record<string, unknown>)[segment] : undefined, catalog) as string | undefined;
}

export function translate(key: TranslationKey | string, language: SupportedLanguage = 'en', variables: Record<string, string | number> = {}): string {
  const requested = isSupportedLanguage(language) ? language : 'en';
  const value = resolve(catalogs[requested], key) ?? resolve(english, key) ?? `[${key}]`;
  return value.replace(/{{\s*([a-zA-Z0-9_]+)\s*}}/g, (_match, name: string) => escapeInterpolation(variables[name] === undefined ? `{{${name}}}` : String(variables[name])));
}

export function pluralize(key: 'messages.count', count: number, language: SupportedLanguage = 'en'): string {
  return translate(`${key}_${count === 1 ? 'one' : 'other'}`, language, { count });
}

export function formatDate(value: string | number | Date, language: SupportedLanguage = 'en', options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(localeForLanguage(isSupportedLanguage(language) ? language : 'en'), options).format(new Date(value));
}

export function formatNumber(value: number, language: SupportedLanguage = 'en', options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(localeForLanguage(isSupportedLanguage(language) ? language : 'en'), options).format(value);
}

export function formatCurrencyMinor(amountMinor: bigint | number | string, currency = 'NGN', language: SupportedLanguage = 'en'): string {
  const minor = typeof amountMinor === 'bigint' ? amountMinor : BigInt(amountMinor);
  const major = Number(minor) / 100;
  return new Intl.NumberFormat(localeForLanguage(isSupportedLanguage(language) ? language : 'en'), { style: 'currency', currency }).format(major);
}

export function localeFor(language: SupportedLanguage): SupportedLocale { return localeForLanguage(language); }
export function translationKeys(catalog: Catalog = english): string[] { return flatten(catalog); }

function flatten(value: unknown, prefix = ''): string[] { if (!value || typeof value !== 'object') return prefix ? [prefix] : []; return Object.entries(value).flatMap(([key, child]) => flatten(child, prefix ? `${prefix}.${key}` : key)); }
function escapeInterpolation(value: string): string { return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] || character)); }
