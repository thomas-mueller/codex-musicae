// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { contrastRatio, hexToHsl, hslToHex, readableOn, relativeLuminance, withAlpha } from './color';

const DIGITS = 6;
const WCAG_MAX_CONTRAST = 21;

describe('color', () => {
  it('UIX-048 luminance of black and white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, DIGITS);
  });

  it('UIX-048 contrast of black on white is the WCAG maximum', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(WCAG_MAX_CONTRAST, DIGITS);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(WCAG_MAX_CONTRAST, DIGITS);
  });

  it('UIX-048 a dark icon on yellow, a light icon on dark red, either is picked by contrast', () => {
    expect(readableOn('#FDD835', '#202124', '#FFFFFF')).toBe('#202124');
    expect(readableOn('#D32F2F', '#202124', '#FFFFFF')).toBe('#FFFFFF');
    expect(readableOn('#212121', '#202124', '#FFFFFF')).toBe('#FFFFFF');
  });

  it('MRK-057 appends the alpha to a color', () => {
    expect([withAlpha('#E53935', 1), withAlpha('#E53935', 0.75), withAlpha('#000000', 0)]).toEqual(['#E53935ff', '#E53935bf', '#00000000']);
  });
});

describe('hue, saturation and lightness', () => {
  const cases: ReadonlyArray<[string, number, number, number]> = [
    ['#000000', 0, 0, 0],
    ['#FFFFFF', 0, 0, 100],
    ['#808080', 0, 0, 50],
    ['#FF0000', 0, 100, 50],
    ['#00FF00', 120, 100, 50],
    ['#0000FF', 240, 100, 50],
    ['#FF00FF', 300, 100, 50],
    ['#800000', 0, 100, 25],
  ];

  it.each(cases)('ANN-020 %s is hue %i, saturation %i, lightness %i, and back', (hex, h, s, l) => {
    expect(hexToHsl(hex)).toEqual({ h, s, l });
    expect(hslToHex({ h, s, l })).toBe(hex);
  });

  it('ANN-020 lower case is read; the end of the hue circle is its start', () => {
    expect(hexToHsl('#ff0000')).toEqual({ h: 0, s: 100, l: 50 });
    expect(hslToHex({ h: 360, s: 100, l: 50 })).toBe('#FF0000');
  });
});
