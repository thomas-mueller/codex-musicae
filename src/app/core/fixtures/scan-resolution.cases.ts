/**
 * Fixtures: core/scan-resolution
 * Requirements: DET-036, DET-037
 * Expected values were derived by hand from the rule. Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { PageScan, ScanRules } from '../scan-resolution';

/** A page of 8 x 10 inches. */
export const PAGE = { width: 576, height: 720 };
export const RULES: ScanRules = { tolerance: 0.2, minPageCoverage: 0.5, squareTolerance: 0.01, maxScanPixels: 32_000_000 };
export const MAX_PIXELS = 12_000_000;

/** A scan of the whole page at `dpi`. */
const full = (dpi: number): PageScan => ({ widthPx: 8 * dpi, heightPx: 10 * dpi, rect: { x: 0, y: 0, width: 576, height: 720 } });

export const scanCases: ReadonlyArray<{ id: string; name: string; scan: PageScan; wanted: number; dpi: number | null; maxPixels?: number }> = [
  { id: 'SC01', name: 'exactly the resolution asked for', scan: full(150), wanted: 150, dpi: 150 },
  { id: 'SC02', name: 'a little above', scan: full(151), wanted: 150, dpi: 151 },
  { id: 'SC03', name: 'at the upper end of the tolerance', scan: full(180), wanted: 150, dpi: 180 },
  { id: 'SC04', name: 'at the lower end of the tolerance', scan: full(120), wanted: 150, dpi: 120 },
  { id: 'SC05', name: 'above the tolerance', scan: full(181), wanted: 150, dpi: null },
  { id: 'SC06', name: 'below the tolerance', scan: full(119), wanted: 150, dpi: null },
  { id: 'SC07', name: 'a fine scan is reduced as before', scan: full(300), wanted: 150, dpi: null },
  { id: 'SC08', name: 'the tolerance follows the resolution asked for', scan: full(300), wanted: 300, dpi: 300 },
  { id: 'SC09', name: 'a small picture, such as a logo, is no scan of the page', scan: { widthPx: 300, heightPx: 150, rect: { x: 20, y: 20, width: 144, height: 72 } }, wanted: 150, dpi: null },
  { id: 'SC10', name: 'a scan with margins that covers half the page each way counts', scan: { widthPx: 600, heightPx: 750, rect: { x: 144, y: 180, width: 288, height: 360 } }, wanted: 150, dpi: 150 },
  { id: 'SC11', name: 'wide enough but not high enough', scan: { widthPx: 1200, heightPx: 600, rect: { x: 0, y: 0, width: 576, height: 288 } }, wanted: 150, dpi: null },
  { id: 'SC12', name: 'pixels that differ by less than the tolerance across and down count as square', scan: { widthPx: 1200, heightPx: 1503, rect: { x: 0, y: 0, width: 576, height: 720 } }, wanted: 150, dpi: 150 },
  { id: 'SC13', name: 'pixels that are not square', scan: { widthPx: 1200, heightPx: 1600, rect: { x: 0, y: 0, width: 576, height: 720 } }, wanted: 150, dpi: null },
  { id: 'SC14', name: 'a bitmap above the canvas cap', scan: full(150), wanted: 150, dpi: null, maxPixels: 1_799_999 },
  { id: 'SC15', name: 'a bitmap just at the canvas cap', scan: full(150), wanted: 150, dpi: 150, maxPixels: 1_800_000 },
  { id: 'SC16', name: 'a picture without pixels', scan: { widthPx: 0, heightPx: 0, rect: { x: 0, y: 0, width: 576, height: 720 } }, wanted: 150, dpi: null },
];

/**
 * The first look on the same page (8 inches wide), 150 dpi asked for: a picture can qualify from 150 x 0.8 x 0.5 = 60 dpi
 * (480 px) on, measured over the width of the page, up to 32 000 000 pixels with the proportions of the page (5059 px wide);
 * a finer scan than asked for is reduced.
 */
export const firstLookCases: ReadonlyArray<{ id: string; name: string; widths: readonly number[] | null; wanted: number; look: boolean }> = [
  { id: 'FL01', name: 'a scan at the resolution asked for', widths: [1200], wanted: 150, look: true },
  { id: 'FL02', name: 'a finer scan, which can be reduced', widths: [1585], wanted: 150, look: true },
  { id: 'FL03', name: 'the widest picture that is not too large', widths: [5059], wanted: 150, look: true },
  { id: 'FL10', name: 'a picture that is too large', widths: [5060], wanted: 150, look: false },
  { id: 'FL04', name: 'the narrowest picture that can qualify', widths: [480], wanted: 150, look: true },
  { id: 'FL05', name: 'too coarse to qualify', widths: [479], wanted: 150, look: false },
  { id: 'FL06', name: 'one picture that can qualify among others', widths: [100, 1200], wanted: 150, look: true },
  { id: 'FL07', name: 'only small pictures', widths: [479, 100], wanted: 150, look: false },
  { id: 'FL08', name: 'the range follows the resolution asked for', widths: [959], wanted: 300, look: false },
  { id: 'FL09', name: 'no answer from the list', widths: null, wanted: 150, look: true },
];

/**
 * DET-037: the pixel route on the same page, 150 dpi asked for and reduced to 150 dpi, at most 12 000 000 pixels as they are. `target` null: the pixels stay as they are. `mode` null: the pixels are not used.
 */
export const pixelCases: ReadonlyArray<{ id: string; name: string; scan: PageScan; mode: 'own' | 'reduced' | null }> = [
  { id: 'PX01', name: 'at the upper end of the tolerance', scan: full(180), mode: 'own' },
  { id: 'PX02', name: 'at the lower end of the tolerance', scan: full(120), mode: 'own' },
  { id: 'PX03', name: 'just above the tolerance', scan: full(181), mode: 'reduced' },
  { id: 'PX04', name: 'a fine scan', scan: full(400), mode: 'reduced' },
  { id: 'PX05', name: 'just below the tolerance', scan: full(119), mode: null },
  { id: 'PX06', name: 'a scan with more pixels than the route takes', scan: full(650), mode: null },
  { id: 'PX07', name: 'a small picture', scan: { widthPx: 900, heightPx: 450, rect: { x: 20, y: 20, width: 144, height: 72 } }, mode: null },
  { id: 'PX08', name: 'one of its pixels beyond the page', scan: { widthPx: 1201, heightPx: 1500, rect: { x: -0.48, y: 0, width: 576.48, height: 720 } }, mode: 'own' },
  { id: 'PX09', name: 'two of its pixels beyond the page', scan: { widthPx: 1202, heightPx: 1500, rect: { x: -0.96, y: 0, width: 576.96, height: 720 } }, mode: null },
  { id: 'PX10', name: 'pixels that are not square, near the resolution', scan: { widthPx: 1200, heightPx: 1600, rect: { x: 0, y: 0, width: 576, height: 720 } }, mode: null },
  { id: 'PX11', name: 'pixels that are not square, finer', scan: { widthPx: 2400, heightPx: 3200, rect: { x: 0, y: 0, width: 576, height: 720 } }, mode: 'reduced' },
];
