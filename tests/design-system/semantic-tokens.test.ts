import {
  lightSemanticTokens,
  darkSemanticTokens,
  SemanticColorScheme,
} from '../../packages/design-system/src/tokens/semantic.ts';

export function testSemanticColorTokens(): { name: string; passed: boolean; error?: string } {
  const name = 'Semantic Color Tokens & Light/Dark Theme Parity';
  try {
    const requiredKeys: (keyof SemanticColorScheme)[] = [
      'primary',
      'primaryContainer',
      'onPrimary',
      'onPrimaryContainer',
      'secondary',
      'secondaryContainer',
      'onSecondary',
      'onSecondaryContainer',
      'accent',
      'accentContainer',
      'onAccent',
      'onAccentContainer',
      'background',
      'surface',
      'surfaceVariant',
      'card',
      'textPrimary',
      'textSecondary',
      'textMuted',
      'border',
      'divider',
      'success',
      'warning',
      'error',
      'info',
      'disabled',
    ];

    // Check light tokens
    for (const key of requiredKeys) {
      if (!lightSemanticTokens[key]) {
        return { name, passed: false, error: `Missing light semantic token: ${key}` };
      }
    }

    // Check dark tokens
    for (const key of requiredKeys) {
      if (!darkSemanticTokens[key]) {
        return { name, passed: false, error: `Missing dark semantic token: ${key}` };
      }
    }

    // Verify Primary Arewa Green (#0F5A38) & Sahara Gold (#D4AF37)
    if (lightSemanticTokens.primary !== '#0F5A38') {
      return { name, passed: false, error: 'Light primary token must match brand Arewa Green (#0F5A38)' };
    }

    if (lightSemanticTokens.accent !== '#D4AF37') {
      return { name, passed: false, error: 'Light accent token must match brand Sahara Gold (#D4AF37)' };
    }

    return { name, passed: true };
  } catch (err) {
    return { name, passed: false, error: String(err) };
  }
}
