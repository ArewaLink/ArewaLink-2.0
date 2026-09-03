/**
 * ArewaLink 2.0 Typography Tokens
 * Primary Typeface: Plus Jakarta Sans
 * Monospace Typeface: JetBrains Mono
 */

export const typography = {
  fontFamilies: {
    sans: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    mono: "'JetBrains Mono', 'Fira Code', monospace",
  },
  fontSize: {
    xs: { size: '0.75rem', lineHeight: '1rem' },      // 12px / 16px
    sm: { size: '0.875rem', lineHeight: '1.25rem' },  // 14px / 20px
    base: { size: '1rem', lineHeight: '1.5rem' },     // 16px / 24px
    lg: { size: '1.125rem', lineHeight: '1.75rem' },  // 18px / 28px
    xl: { size: '1.25rem', lineHeight: '1.75rem' },   // 20px / 28px
    '2xl': { size: '1.5rem', lineHeight: '2rem' },    // 24px / 32px
    '3xl': { size: '1.875rem', lineHeight: '2.25rem' },// 30px / 36px
    '4xl': { size: '2.25rem', lineHeight: '2.5rem' },  // 36px / 40px
  },
  fontWeight: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
    extrabold: '800',
  },
} as const;

export type TypographyTokens = typeof typography;
