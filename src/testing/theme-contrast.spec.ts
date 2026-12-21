import { readFileSync } from 'node:fs';

import { contrastRatio } from '../app/core';
import { TUNABLES } from '../config/tunables';

const TEXT = 4.5; // WCAG AA, text
const GRAPHIC = 3; // WCAG AA, icons, large text and lines
const BYTE = 255;
const HEX_RADIX = 16;

/** The generated tonal palettes of the theme (src/app/ui/theme/_theme-colors.scss): palette name -> tone -> color. */
function palette(name: string): ReadonlyMap<number, string> {
  const scss = readFileSync('src/app/ui/theme/_theme-colors.scss', 'utf8');
  const block = scss.match(new RegExp(`\\n {2}${name}: \\(([\\s\\S]*?)\\n {2}\\),`))?.[1] ?? '';
  return new Map([...block.matchAll(/(\d+): (#[0-9a-f]{6})/g)].map((m) => [Number(m[1]), (m[2] ?? '').toUpperCase()]));
}

const tone = (name: string, at: number): string => palette(name).get(at) ?? '';

/** A fill at `opacity` over white, as the page shows a highlight multiplied onto it. */
function overWhite(fill: string, opacity: number): string {
  const channels = [1, 3, 5].map((at) => Math.round(BYTE - (BYTE - parseInt(fill.slice(at, at + 2), HEX_RADIX)) * opacity));
  return `#${channels.map((c) => c.toString(HEX_RADIX).padStart(2, '0')).join('')}`.toUpperCase();
}

const { colors } = TUNABLES;
const primary = tone('primary', 40);
const onPrimary = tone('primary', 100);
const [blue, gold] = colors.slideHighlight.colors;

/** [name, foreground, background, minimum ratio] */
const PAIRS: readonly [string, string, string, number][] = [
  ['icons and text on the bars', colors.iconDefault, colors.barBackground, TEXT],
  ['tooltip: the bar color on the icon color', colors.barBackground, colors.iconDefault, TEXT],
  ['text of the primary color on the bars', primary, colors.barBackground, TEXT],
  ['text of the primary color on the paper', primary, colors.paper, TEXT],
  ['text on the primary color', onPrimary, primary, TEXT],
  ['text on the accent color (hint bar)', colors.onAccent, colors.accent, TEXT],
  ['accent frame on the paper', colors.accent, colors.paper, GRAPHIC],
  ['accent frame on the canvas', colors.accent, colors.canvasGrey, GRAPHIC],
  ['selected tool and open button', colors.iconDefault, colors.brandGold, TEXT],
  ['gold progress on its dark track', colors.brandGold, colors.progressTrack, GRAPHIC],
  ['current file (tonal button) and hint bubble', colors.iconDefault, colors.tint, TEXT],
  ['slide break line on the paper', colors.markBreak, colors.paper, GRAPHIC],
  ['system number on the paper', colors.orgNumber.color, colors.paper, GRAPHIC],
  ['system number on the first highlight', blue?.number ?? '', overWhite(blue?.fill ?? '', colors.slideHighlight.opacity), GRAPHIC],
  ['system number on the second highlight', gold?.number ?? '', overWhite(gold?.fill ?? '', colors.slideHighlight.opacity), GRAPHIC],
  ['text on a jump chip', colors.onAccent, colors.jumpPalette[0] ?? '', TEXT],
  ['text on a bookmark chip', colors.iconDefault, colors.bookmarkPalette[0] ?? '', TEXT],
  ['text on a start chip', colors.onAccent, colors.markStart, TEXT],
  ['text on a stop chip', colors.onAccent, colors.markStop, TEXT],
];

describe('theme contrast (UIX-073)', () => {
  it.each(PAIRS)('UIX-073 %s meets WCAG AA', (_name, foreground, background, minimum) => {
    expect(foreground).toMatch(/^#[0-9A-F]{6}$/i);
    expect(background).toMatch(/^#[0-9A-F]{6}$/i);
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(minimum);
  });

  it('UIX-073 the accent is the primary color of the theme and the splash color the tile of the icon', () => {
    expect(colors.accent.toUpperCase()).toBe(primary);
    const icon = readFileSync('docs/branding/app-icon-free.svg', 'utf8').match(/<rect[^>]*fill="(#[0-9A-Fa-f]{6})"/)?.[1];
    expect(colors.brandBlue.toUpperCase()).toBe(icon?.toUpperCase());
  });
});
