/**
 * core/color — picks a readable foreground for a filled background; translucent fills; hue, saturation and lightness.
 * Requirements: UIX-011, ANN-001, ANN-020, MRK-057.
 * Colors are '#RRGGBB'. Contrast ratio and relative luminance as in WCAG 2.
 */
const BYTE_MAX = 255;
const HEX_RADIX = 16;
const CHANNEL_DIGITS = 2;
const LINEAR_THRESHOLD = 0.04045;
const LINEAR_SLOPE = 12.92;
const GAMMA_OFFSET = 0.055;
const GAMMA_SCALE = 1.055;
const GAMMA = 2.4;
const WEIGHT_RED = 0.2126;
const WEIGHT_GREEN = 0.7152;
const WEIGHT_BLUE = 0.0722;
const CONTRAST_OFFSET = 0.05;
export const HUE_MAX = 360;
export const PERCENT_MAX = 100;
const SECTORS = 6;
const TWELFTHS = 12;
/** A third and a quarter of the hue circle, in twelfths. */
const THIRD = 4;
const QUARTER = 3;
/** Offsets of red, green and blue on the hue circle, in twelfths of it. */
const CHANNEL_OFFSETS = [0, 2 * THIRD, THIRD];
/** A channel falls from this twelfth of its circle and rises again before that one. */
const FALL = QUARTER;
const RISE = TWELFTHS - FALL;
/** The sector of the hue circle where green and where blue lead: red leads in sector 0. */
const GREEN_SECTOR = 2;
const BLUE_SECTOR = SECTORS - GREEN_SECTOR;

/** Hue 0..360 degrees, saturation and lightness 0..100 percent; whole numbers. */
export interface Hsl {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

function channels(hex: string): [number, number, number] {
  const digits = hex.replace('#', '');
  return [0, 1, 2].map((i) => parseInt(digits.slice(i * CHANNEL_DIGITS, (i + 1) * CHANNEL_DIGITS), HEX_RADIX)) as [number, number, number];
}

function linear(channel: number): number {
  const c = channel / BYTE_MAX;
  return c <= LINEAR_THRESHOLD ? c / LINEAR_SLOPE : Math.pow((c + GAMMA_OFFSET) / GAMMA_SCALE, GAMMA);
}

/** 0 (black) .. 1 (white). */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = channels(hex).map(linear) as [number, number, number];
  return WEIGHT_RED * r + WEIGHT_GREEN * g + WEIGHT_BLUE * b;
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + CONTRAST_OFFSET) / (dark + CONTRAST_OFFSET);
}

/** Whichever of `a` and `b` has the higher contrast with `background` (`a` on a tie). */
export function readableOn(background: string, a: string, b: string): string {
  return contrastRatio(background, a) >= contrastRatio(background, b) ? a : b;
}

/** The color '#RRGGBB' with the alpha 0..1, as '#RRGGBBAA'. MRK-057 */
export function withAlpha(hex: string, alpha: number): string {
  return `${hex}${Math.round(alpha * BYTE_MAX).toString(HEX_RADIX).padStart(CHANNEL_DIGITS, '0')}`;
}

/** '#RRGGBB' as hue, saturation and lightness; a gray has hue 0. ANN-020 */
export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = channels(hex).map((c) => c / BYTE_MAX) as [number, number, number];
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const l = (high + low) / 2;
  const delta = high - low;
  if (delta === 0) {
    return { h: 0, s: 0, l: Math.round(l * PERCENT_MAX) };
  }
  const sector = high === r ? ((g - b) / delta + SECTORS) % SECTORS : high === g ? (b - r) / delta + GREEN_SECTOR : (r - g) / delta + BLUE_SECTOR;
  const s = delta / (1 - Math.abs(2 * l - 1));
  return { h: Math.round((sector * HUE_MAX) / SECTORS), s: Math.round(s * PERCENT_MAX), l: Math.round(l * PERCENT_MAX) };
}

/** Hue, saturation and lightness as '#RRGGBB' in upper case. ANN-020 */
export function hslToHex({ h, s, l }: Hsl): string {
  const lightness = l / PERCENT_MAX;
  const chroma = (s / PERCENT_MAX) * Math.min(lightness, 1 - lightness);
  const channel = (offset: number): string => {
    const k = (offset + h / (HUE_MAX / TWELFTHS)) % TWELFTHS;
    const value = lightness - chroma * Math.max(-1, Math.min(k - FALL, RISE - k, 1));
    return Math.round(value * BYTE_MAX).toString(HEX_RADIX).padStart(CHANNEL_DIGITS, '0');
  };
  return `#${CHANNEL_OFFSETS.map(channel).join('')}`.toUpperCase();
}
