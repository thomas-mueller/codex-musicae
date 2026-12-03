/**
 * Fixtures: core/stroke-width
 * Requirements: ANN-024, ANN-046
 */
import type { ParamRange } from '../detection-params';
import type { CursorShape } from '../stroke-width';

export const CROSSHAIR_BELOW_PX = 6;

export const cursorCases: ReadonlyArray<{ id: string; name: string; widthPt: number; pxPerPt: number; expected: CursorShape }> = [
  { id: 'SC01', name: 'a thin pen stroke at fit scale is a crosshair', widthPt: 1, pxPerPt: 1.5, expected: { kind: 'crosshair' } },
  { id: 'SC02', name: 'the same stroke zoomed in is a circle', widthPt: 1, pxPerPt: 6, expected: { kind: 'circle', diameterPx: 6 } },
  { id: 'SC03', name: 'a normal highlighter stroke is a circle of its size', widthPt: 14, pxPerPt: 1.5, expected: { kind: 'circle', diameterPx: 21 } },
  { id: 'SC04', name: 'a thick stroke zoomed in is a large circle', widthPt: 32, pxPerPt: 8, expected: { kind: 'circle', diameterPx: 256 } },
  { id: 'SC05', name: 'a thick stroke on a tiny slide is a crosshair', widthPt: 5, pxPerPt: 1, expected: { kind: 'crosshair' } },
];

export const widthRange: ParamRange = { min: 0.5, max: 5, step: 0.5, precision: 0.5 };
export const V1_WIDTHS = [0.5, 1, 2] as const;
export const FALLBACK = 1;

export const storedWidthCases: ReadonlyArray<{ id: string; name: string; stored: unknown; expected: number }> = [
  { id: 'SW01', name: 'a stored width is kept', stored: { widthPt: 3.5 }, expected: 3.5 },
  { id: 'SW02', name: 'a width between two steps goes to the nearest one', stored: { widthPt: 1.7 }, expected: 1.5 },
  { id: 'SW03', name: 'a width below the minimum is raised', stored: { widthPt: 0.1 }, expected: 0.5 },
  { id: 'SW04', name: 'a width above the maximum is lowered', stored: { widthPt: 40 }, expected: 5 },
  { id: 'SW05', name: 'V1 index 0', stored: { widthIndex: 0 }, expected: 0.5 },
  { id: 'SW06', name: 'V1 index 1', stored: { widthIndex: 1 }, expected: 1 },
  { id: 'SW07', name: 'V1 index 2', stored: { widthIndex: 2 }, expected: 2 },
  { id: 'SW08', name: 'a width wins over a V1 index', stored: { widthPt: 4, widthIndex: 0 }, expected: 4 },
  { id: 'SW09', name: 'an index V1 did not have', stored: { widthIndex: 3 }, expected: FALLBACK },
  { id: 'SW10', name: 'a broken index', stored: { widthIndex: 1.5 }, expected: FALLBACK },
  { id: 'SW11', name: 'a width that is no number', stored: { widthPt: 'wide' }, expected: FALLBACK },
  { id: 'SW12', name: 'NaN', stored: { widthPt: Number.NaN }, expected: FALLBACK },
  { id: 'SW13', name: 'no object', stored: 'red', expected: FALLBACK },
  { id: 'SW14', name: 'nothing stored', stored: undefined, expected: FALLBACK },
];
