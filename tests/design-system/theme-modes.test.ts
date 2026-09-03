import { semanticTokens } from '../../packages/design-system/src/tokens/semantic.ts';

export function testThemeModeContrast(): { name: string; passed: boolean; error?: string } {
  const name = 'Theme Mode Structural Differentiation & Safety';
  try {
    const light = semanticTokens.light;
    const dark = semanticTokens.dark;

    if (light.background === dark.background) {
      return { name, passed: false, error: 'Light and dark background tokens must differ' };
    }

    if (light.textPrimary === dark.textPrimary) {
      return { name, passed: false, error: 'Light and dark textPrimary tokens must differ' };
    }

    // Verify dark mode deep charcoal pine
    if (dark.background !== '#0F1411') {
      return { name, passed: false, error: 'Dark background must equal #0F1411 (Deep Charcoal Pine)' };
    }

    return { name, passed: true };
  } catch (err) {
    return { name, passed: false, error: String(err) };
  }
}
