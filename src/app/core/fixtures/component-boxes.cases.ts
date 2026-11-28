/**
 * Fixtures: core/component-boxes and core/detection-params (V2)
 * Requirements: DET-034, DET-033, DET-032
 * Expected values were derived by hand from the rules of V2-M08 S1.
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { Size } from '../geometry';
import type { ConnectedComponent } from '../system-selection';

const c = (x: number, y: number, width: number, height: number, area: number): ConnectedComponent => ({ rect: { x, y, width, height }, area });

const BITMAP: Size = { width: 200, height: 400 };
/** Half the bitmap horizontally, a quarter vertically: a non-uniform factor shows a swapped axis. */
const PAGE: Size = { width: 100, height: 100 };

export const componentBoxCapCases: ReadonlyArray<{ id: string; name: string; pages: number; perPage: number; perDocument: number; expected: number }> = [
  { id: 'BC01', name: 'a short document gets the page limit', pages: 5, perPage: 100, perDocument: 1000, expected: 100 },
  { id: 'BC02', name: 'a long document gets an equal share of the document limit, rounded down', pages: 281, perPage: 4096, perDocument: 524288, expected: 1865 },
  { id: 'BC03', name: 'the share equal to the page limit', pages: 10, perPage: 100, perDocument: 1000, expected: 100 },
  { id: 'BC04', name: 'without a page count the page limit holds', pages: 0, perPage: 100, perDocument: 1000, expected: 100 },
  { id: 'BC05', name: 'more pages than the document limit keep nothing', pages: 11, perPage: 100, perDocument: 10, expected: 0 },
];

export const retainBoxCases: ReadonlyArray<{ id: string; name: string; components: readonly ConnectedComponent[]; cap: number; bitmap: Size; page: Size; expected: readonly (readonly [number, number, number, number])[] }> = [
  { id: 'BX01', name: 'boxes are converted to page space', components: [c(20, 40, 100, 80, 7)], cap: 5, bitmap: BITMAP, page: PAGE, expected: [[10, 10, 50, 20]] },
  { id: 'BX02', name: 'above the cap the largest pixel areas stay, largest first', components: [c(0, 0, 2, 4, 5), c(0, 8, 2, 4, 90), c(0, 16, 2, 4, 40)], cap: 2, bitmap: BITMAP, page: PAGE, expected: [[0, 2, 1, 1], [0, 4, 1, 1]] },
  { id: 'BX03', name: 'equal areas are ordered by y, then x, width and height', components: [c(4, 8, 2, 4, 9), c(2, 8, 2, 4, 9), c(2, 4, 4, 4, 9), c(2, 4, 2, 8, 9), c(2, 4, 2, 4, 9)], cap: 5, bitmap: BITMAP, page: PAGE, expected: [[1, 1, 1, 1], [1, 1, 1, 2], [1, 1, 2, 1], [1, 2, 1, 1], [2, 2, 1, 1]] },
  { id: 'BX04', name: 'a cap of 0 keeps nothing', components: [c(0, 0, 2, 4, 5)], cap: 0, bitmap: BITMAP, page: PAGE, expected: [] },
  { id: 'BX05', name: 'no components give no boxes', components: [], cap: 5, bitmap: BITMAP, page: PAGE, expected: [] },
];

/** The block sizes of the V1 levels (31 / 47 / 63 at 100 / 150 / 200 dpi) follow from 47 at 150 dpi. */
export const blockSizeCases: ReadonlyArray<{ id: string; name: string; dpi: number; referenceDpi: number; referenceBlock: number; minimum: number; expected: number }> = [
  { id: 'BS01', name: 'the V1 fast level', dpi: 100, referenceDpi: 150, referenceBlock: 47, minimum: 3, expected: 31 },
  { id: 'BS02', name: 'the reference resolution', dpi: 150, referenceDpi: 150, referenceBlock: 47, minimum: 3, expected: 47 },
  { id: 'BS03', name: 'the V1 fine level', dpi: 200, referenceDpi: 150, referenceBlock: 47, minimum: 3, expected: 63 },
  { id: 'BS04', name: 'an even value goes up to the next odd one', dpi: 100, referenceDpi: 100, referenceBlock: 48, minimum: 3, expected: 49 },
  { id: 'BS05', name: 'never below the minimum', dpi: 3, referenceDpi: 150, referenceBlock: 47, minimum: 3, expected: 3 },
];
