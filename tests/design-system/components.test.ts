import { radii, spacing, elevation } from '../../packages/design-system/src/tokens/spacing.ts';

export function testComponentTokensAndScales(): { name: string; passed: boolean; error?: string } {
  const name = 'Component Radius, Spacing & Elevation Token Bounds';
  try {
    if (radii.none !== '0px' || radii.full !== '9999px') {
      return { name, passed: false, error: 'Radii boundary tokens are invalid' };
    }

    if (spacing[0] !== '0px' || spacing[4] !== '16px' || spacing[8] !== '32px') {
      return { name, passed: false, error: 'Spacing mathematical grid violated' };
    }

    if (!elevation.sm || !elevation.md || !elevation.lg) {
      return { name, passed: false, error: 'Elevation shadow definitions missing' };
    }

    return { name, passed: true };
  } catch (err) {
    return { name, passed: false, error: String(err) };
  }
}
