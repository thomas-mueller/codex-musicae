/**
 * Fixtures: core/system-number
 * Requirements: ORG-030, ORG-031
 * Expected values were derived by hand from the rules of V2-M08 S4.
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { Size } from '../geometry';
import type { NumberSizeStyle, WeightMapping } from '../system-number';

export const MAPPING: WeightMapping = { narrow: { aspect: 5, weight: 200 }, wide: { aspect: 15, weight: 600 } };
/** A digit covers 0.8 of the height and is 0.72 em high; it is 0.5 em wide here, for round numbers. */
export const STYLE: NumberSizeStyle = { heightRatio: 0.8, digitEm: 0.72, advanceEm: 0.5, minPx: 8 };

export const weightCases: ReadonlyArray<{ id: string; name: string; box: Size; expected: number }> = [
  { id: 'NW01', name: 'at the narrow point', box: { width: 500, height: 100 }, expected: 200 },
  { id: 'NW02', name: 'at the wide point', box: { width: 600, height: 40 }, expected: 600 },
  { id: 'NW03', name: 'half way between', box: { width: 500, height: 50 }, expected: 400 },
  { id: 'NW04', name: 'taller than the narrow point stays light', box: { width: 100, height: 400 }, expected: 200 },
  { id: 'NW05', name: 'flatter than the wide point stays bold', box: { width: 500, height: 10 }, expected: 600 },
  { id: 'NW06', name: 'a whole number', box: { width: 701, height: 100 }, expected: 280 },
  { id: 'NW07', name: 'only the shape counts, not the size', box: { width: 50, height: 5 }, expected: 400 },
  { id: 'NW08', name: 'a box without height is as flat as can be', box: { width: 500, height: 0 }, expected: 600 },
];

export const sizeCases: ReadonlyArray<{ id: string; name: string; box: Size; scale: number; digits: number; expected: number }> = [
  { id: 'NS01', name: 'the V1 size when it fits', box: { width: 500, height: 90 }, scale: 1, digits: 1, expected: 100 },
  { id: 'NS02', name: 'the V1 size follows the scale', box: { width: 500, height: 90 }, scale: 0.5, digits: 2, expected: 50 },
  { id: 'NS03', name: 'reduced to the width of the system', box: { width: 60, height: 90 }, scale: 1, digits: 2, expected: 60 },
  { id: 'NS04', name: 'more digits need a smaller size', box: { width: 60, height: 90 }, scale: 1, digits: 3, expected: 40 },
  { id: 'NS05', name: 'exactly fitting stays the V1 size', box: { width: 100, height: 90 }, scale: 1, digits: 2, expected: 100 },
  { id: 'NS06', name: 'never under the floor, also when it does not fit', box: { width: 5, height: 90 }, scale: 1, digits: 2, expected: 8 },
  { id: 'NS07', name: 'a low system is lifted to the floor', box: { width: 500, height: 4 }, scale: 1, digits: 1, expected: 8 },
];
