/**
 * ArewaLink 2.0 Centralized Color Tokens
 * Cultural Identity: Northern Nigerian Heritage Green (#0F5A38) & Sahara Gold (#D4AF37)
 */

export const colors = {
  // Primary: Arewa Green
  primary: {
    50: '#EBF5F0',
    100: '#D2E8DD',
    200: '#A5D2BC',
    300: '#73B896',
    400: '#419E70',
    500: '#1B8A5A',
    600: '#0F5A38', // Brand Primary Default
    700: '#0B4228',
    800: '#072E1C',
    900: '#041B10',
  },

  // Accent: Sahara Gold
  accent: {
    50: '#FDFBF0',
    100: '#FAF4D8',
    200: '#F4E7B0',
    300: '#EED986',
    400: '#E5C158',
    500: '#D4AF37', // Brand Accent Default
    600: '#B89628',
    700: '#8E731C',
    800: '#645112',
    900: '#3D3008',
  },

  // Semantic Feedback
  semantic: {
    success: '#10B981',
    warning: '#F59E0B',
    error: '#EF4444',
    info: '#3B82F6',
  },

  // Surfaces & Backgrounds
  surface: {
    dark: {
      bg: '#0F1411',
      card: '#161E1A',
      cardHover: '#1C2722',
      border: '#24322B',
      textPrimary: '#F0F4F2',
      textSecondary: '#9AAFA5',
      textMuted: '#677E73',
    },
    light: {
      bg: '#F8FAF9',
      card: '#FFFFFF',
      cardHover: '#F2F6F4',
      border: '#E2E8E5',
      textPrimary: '#141D18',
      textSecondary: '#4F655A',
      textMuted: '#859C90',
    },
  },
} as const;

export type ColorTokens = typeof colors;
