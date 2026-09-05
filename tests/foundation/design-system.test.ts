import { colors } from '../../packages/design-system/src/tokens/colors.ts';
import { typography } from '../../packages/design-system/src/tokens/typography.ts';
import { spacing, radii } from '../../packages/design-system/src/tokens/spacing.ts';

export function testDesignSystemTokens(): { name: string; passed: boolean; error?: string } {
  const testName = 'Design System Token Consistency';
  try {
    // Assert Primary Arewa Green is configured
    if (colors.primary[600] !== '#0F5A38') {
      throw new Error(`Expected primary[600] to be #0F5A38, got ${colors.primary[600]}`);
    }

    // Assert Accent Sahara Gold is configured
    if (colors.accent[500] !== '#D4AF37') {
      throw new Error(`Expected accent[500] to be #D4AF37, got ${colors.accent[500]}`);
    }

    // Assert Typography family exists
    if (!typography.fontFamilies.sans.includes('Plus Jakarta Sans')) {
      throw new Error('Expected Plus Jakarta Sans in font families');
    }

    // Assert Spacing base is defined
    if (spacing[4] !== '16px' || radii.md !== '8px') {
      throw new Error('Spacing or radii scale mismatch');
    }

    return { name: testName, passed: true };
  } catch (err: unknown) {
    return { name: testName, passed: false, error: err instanceof Error ? err.message : String(err) };
  }
}
