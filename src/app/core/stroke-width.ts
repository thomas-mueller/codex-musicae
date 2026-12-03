/**
 * core/stroke-width — the thickness of a drawing tool and the cursor that shows it. Requirements: ANN-024, ANN-046.
 * Widths are PDF points, which are also the units of the slide; sizes on screen are CSS pixels.
 */
import { roundToRange } from './detection-params';
import type { ParamRange } from './detection-params';

export type CursorShape =
  | { readonly kind: 'crosshair' }
  /** A circle of the size of the stroke on screen. */
  | { readonly kind: 'circle'; readonly diameterPx: number };

/** `pxPerPt` is the display scale times the zoom. A stroke thinner on screen than `crosshairBelowPx` gets a crosshair. */
export function cursorShape(widthPt: number, pxPerPt: number, crosshairBelowPx: number): CursorShape {
  const diameterPx = widthPt * pxPerPt;
  return diameterPx < crosshairBelowPx ? { kind: 'crosshair' } : { kind: 'circle', diameterPx };
}

/**
 * The width of a stored tool setting: its `widthPt`, else the width that its V1 `widthIndex` stood for (`v1WidthsPt`),
 * rounded to the precision of `range` and moved into it; else `fallback`.
 */
export function storedWidthPt(stored: unknown, v1WidthsPt: readonly number[], range: ParamRange, fallback: number): number {
  const { widthPt, widthIndex } = typeof stored === 'object' && stored !== null ? (stored as { widthPt?: unknown; widthIndex?: unknown }) : {};
  const width = typeof widthPt === 'number' && Number.isFinite(widthPt) ? widthPt : typeof widthIndex === 'number' ? v1WidthsPt[widthIndex] : undefined;
  return width === undefined ? fallback : roundToRange(width, range);
}
