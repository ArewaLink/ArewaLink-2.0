/**
 * ArewaLink 2.0 Semantic Color Tokens
 * Centralized theme tokens ensuring strict light/dark parity and accessibility compliance.
 */

export interface SemanticColorScheme {
  // Primary (Arewa Green)
  primary: string;
  primaryContainer: string;
  onPrimary: string;
  onPrimaryContainer: string;

  // Secondary (Supporting Forest Slate)
  secondary: string;
  secondaryContainer: string;
  onSecondary: string;
  onSecondaryContainer: string;

  // Accent (Sahara Gold)
  accent: string;
  accentContainer: string;
  onAccent: string;
  onAccentContainer: string;

  // Background & Surfaces
  background: string;
  surface: string;
  surfaceVariant: string;
  surfaceHover: string;
  card: string;
  cardHover: string;

  // Text Hierarchy
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;

  // Borders & Dividers
  border: string;
  borderFocus: string;
  divider: string;

  // Semantic Feedback
  success: string;
  successContainer: string;
  onSuccess: string;
  warning: string;
  warningContainer: string;
  onWarning: string;
  error: string;
  errorContainer: string;
  onError: string;
  info: string;
  infoContainer: string;
  onInfo: string;

  // Interaction & Disabled
  disabled: string;
  disabledText: string;
  overlay: string;
}

export const lightSemanticTokens: SemanticColorScheme = {
  // Primary
  primary: '#0F5A38', // Brand Primary Green
  primaryContainer: '#EBF5F0',
  onPrimary: '#FFFFFF',
  onPrimaryContainer: '#041B10',

  // Secondary
  secondary: '#2E493E',
  secondaryContainer: '#D8E5DF',
  onSecondary: '#FFFFFF',
  onSecondaryContainer: '#0C1C15',

  // Accent
  accent: '#D4AF37', // Brand Sahara Gold
  accentContainer: '#FAF4D8',
  onAccent: '#3D3008',
  onAccentContainer: '#645112',

  // Surfaces
  background: '#F8FAF9',
  surface: '#FFFFFF',
  surfaceVariant: '#EEF3F0',
  surfaceHover: '#F2F6F4',
  card: '#FFFFFF',
  cardHover: '#F5F9F7',

  // Text
  textPrimary: '#141D18',
  textSecondary: '#4F655A',
  textMuted: '#859C90',
  textInverse: '#F0F4F2',

  // Borders
  border: '#E2E8E5',
  borderFocus: '#0F5A38',
  divider: '#EBEFEA',

  // Feedback
  success: '#10B981',
  successContainer: '#D1FAE5',
  onSuccess: '#065F46',
  warning: '#F59E0B',
  warningContainer: '#FEF3C7',
  onWarning: '#92400E',
  error: '#EF4444',
  errorContainer: '#FEE2E2',
  onError: '#991B1B',
  info: '#3B82F6',
  infoContainer: '#DBEAFE',
  onInfo: '#1E40AF',

  // Disabled
  disabled: '#E2E8E5',
  disabledText: '#9AAFA5',
  overlay: 'rgba(15, 20, 17, 0.45)',
};

export const darkSemanticTokens: SemanticColorScheme = {
  // Primary
  primary: '#1B8A5A', // High contrast active green for dark mode
  primaryContainer: '#0F5A38',
  onPrimary: '#FFFFFF',
  onPrimaryContainer: '#D2E8DD',

  // Secondary
  secondary: '#73B896',
  secondaryContainer: '#1C2E25',
  onSecondary: '#041B10',
  onSecondaryContainer: '#D2E8DD',

  // Accent
  accent: '#E5C158', // Sahara Gold high contrast
  accentContainer: '#3D3008',
  onAccent: '#1F1703',
  onAccentContainer: '#FAF4D8',

  // Surfaces
  background: '#0F1411', // Deep Charcoal Pine
  surface: '#161E1A',
  surfaceVariant: '#1E2823',
  surfaceHover: '#23302A',
  card: '#161E1A',
  cardHover: '#1C2722',

  // Text
  textPrimary: '#F0F4F2',
  textSecondary: '#9AAFA5',
  textMuted: '#677E73',
  textInverse: '#141D18',

  // Borders
  border: '#24322B',
  borderFocus: '#419E70',
  divider: '#1C2722',

  // Feedback
  success: '#34D399',
  successContainer: '#064E3B',
  onSuccess: '#ECFDF5',
  warning: '#FBBF24',
  warningContainer: '#78350F',
  onWarning: '#FFFBEB',
  error: '#F87171',
  errorContainer: '#7F1D1D',
  onError: '#FEF2F2',
  info: '#60A5FA',
  infoContainer: '#1E3A8A',
  onInfo: '#EFF6FF',

  // Disabled
  disabled: '#24322B',
  disabledText: '#677E73',
  overlay: 'rgba(0, 0, 0, 0.7)',
};

export const semanticTokens = {
  light: lightSemanticTokens,
  dark: darkSemanticTokens,
} as const;
