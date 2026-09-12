import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { english, hausa, translate } from '../../src/localization.ts';

async function source(path: string): Promise<string> {
  return readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
}

export async function testStep54Accessibility(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 54: Accessibility & Inclusive UI Compliance';
  try {
    const [button, input, dialog, sheet, shell, search, mobile, css] = await Promise.all([
      source('packages/design-system/src/components/Button.tsx'),
      source('packages/design-system/src/components/Input.tsx'),
      source('packages/design-system/src/components/Dialog.tsx'),
      source('packages/design-system/src/components/BottomSheet.tsx'),
      source('apps/web/src/shell/WebApplicationShell.tsx'),
      source('apps/web/src/search/GlobalSearchView.tsx'),
      source('apps/mobile/src/notifications/MobileNotificationsView.tsx'),
      source('src/index.css'),
    ]);

    if (!button.includes('aria-busy={isLoading || undefined}') || !button.includes('focus-visible:ring-2')) throw new Error('Button accessibility contract is incomplete');
    if (!input.includes('aria-invalid={error ? true : undefined}') || !input.includes('role="alert"') || input.includes('tabIndex={-1}')) throw new Error('Input keyboard/error accessibility contract is incomplete');
    if (!dialog.includes('aria-modal="true"') || !dialog.includes('document.activeElement') || !dialog.includes('returnFocusRef.current?.focus()')) throw new Error('Dialog focus management contract is incomplete');
    if (!sheet.includes('aria-labelledby') || !sheet.includes('returnFocusRef.current?.focus()')) throw new Error('Bottom sheet accessibility contract is incomplete');
    if (!shell.includes('role="search"') || !shell.includes('aria-label={`Open profile for ${user.fullName}`}') || !shell.includes('<main')) throw new Error('Web shell semantic contract is incomplete');
    if (!search.includes('role="region"') || !search.includes('aria-label="Global search results"')) throw new Error('Search result accessibility contract is incomplete');
    if (!mobile.includes('role="button"') || !mobile.includes('aria-label={`Open notification: ${notif.title}`}') || !mobile.includes('event.key === \'Enter\'')) throw new Error('Mobile notification keyboard contract is incomplete');
    if (!css.includes('prefers-reduced-motion: reduce') || !css.includes('scroll-behavior: auto')) throw new Error('Reduced-motion contract is incomplete');
    if (translate('common.actions.save', 'en') !== english.common.actions.save || translate('common.actions.save', 'ha') !== hausa.common.actions.save) throw new Error('Localization compatibility failed');
    if (translate('missing.accessibility.key', 'ha') !== '[missing.accessibility.key]') throw new Error('Localization fallback regression detected');
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep54Accessibility();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
