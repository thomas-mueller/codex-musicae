/**
 * Fixtures: core/system-selection size limits (V2)
 * Requirements: DET-031, DET-005..DET-009
 * Expected values were derived by hand from the rules of V2-M08 S1.
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { Size } from '../geometry';
import type { ConnectedComponent, SelectionParams } from '../system-selection';

const c = (x: number, y: number, width: number, height: number, area: number): ConnectedComponent => ({ rect: { x, y, width, height }, area });

const SQUARE: Size = { width: 1000, height: 1000 };
const V1: SelectionParams = { minSystemWidthRatio: 0.5, fullWidthSystemRatio: 0.75 };
const limits = (extra: Partial<SelectionParams>): SelectionParams => ({ ...V1, ...extra });
/** A speck: with one other component the largest area gap lies above it, so the threshold is its area (10). */
const SPECK = c(0, 990, 5, 5, 10);
/** Two systems, a narrow component and the speck: areas 9000 8800 30 10, threshold 30. */
const MIXED = [c(100, 100, 800, 100, 9000), c(100, 600, 600, 100, 8800), c(100, 450, 400, 60, 30), SPECK];

interface LimitCase {
  readonly id: string;
  readonly req: string;
  readonly name: string;
  readonly components: readonly ConnectedComponent[];
  readonly bitmap: Size;
  readonly params: SelectionParams;
  /** The selected components as [x, y, width, height] in bitmap pixels, in result order (the page has the bitmap's size). */
  readonly expected: readonly (readonly [number, number, number, number])[];
}

const of = (id: string, name: string, components: readonly ConnectedComponent[], params: SelectionParams, expected: LimitCase['expected'], bitmap: Size = SQUARE, req = 'DET-031'): LimitCase => ({ id, req, name, components, bitmap, params, expected });

export const limitCases: readonly LimitCase[] = [
  of('L01', 'limits absent give the V1 result', MIXED, V1, [[100, 100, 800, 100], [100, 600, 600, 100]]),
  of('L02', 'the unrestricted values 1 / 0 / 1 give the V1 result', MIXED, limits({ maxSystemWidthRatio: 1, minSystemHeightRatio: 0, maxSystemHeightRatio: 1 }), [[100, 100, 800, 100], [100, 600, 600, 100]]),
  of('L03', 'a width exactly at the maximum width stays', [c(0, 100, 600, 100, 9000), SPECK], limits({ maxSystemWidthRatio: 0.6 }), [[0, 100, 600, 100]]),
  of('L04', 'one pixel wider than the maximum width is rejected, whatever the area', [c(0, 100, 601, 100, 9000), SPECK], limits({ maxSystemWidthRatio: 0.6 }), []),
  of('L05', 'wider than the full-width ratio but above the maximum width is rejected', [c(0, 100, 800, 100, 9000), SPECK], limits({ maxSystemWidthRatio: 0.78 }), []),
  of('L06', 'below the maximum width the full-width rule takes a component with a small area', [c(0, 100, 800, 50, 5), c(0, 300, 600, 50, 9000), c(0, 500, 100, 50, 8000)], limits({ maxSystemWidthRatio: 0.9 }), [[0, 100, 800, 50], [0, 300, 600, 50]], SQUARE, 'DET-031 DET-008'),
  of('L07', 'a maximum width under the full-width ratio leaves the area rule: area at the threshold is rejected', [c(0, 100, 700, 50, 10), c(0, 300, 20, 20, 9000), c(0, 500, 20, 20, 8900)], limits({ maxSystemWidthRatio: 0.7 }), [], SQUARE, 'DET-031 DET-006'),
  of('L08', 'a maximum width under the full-width ratio leaves the area rule: area above the threshold stays', [c(0, 100, 700, 50, 9000), SPECK], limits({ maxSystemWidthRatio: 0.7 }), [[0, 100, 700, 50]], SQUARE, 'DET-031 DET-006'),
  of('L09', 'equal minimum and maximum width pass only that width', [c(0, 100, 600, 100, 9000), c(0, 300, 599, 100, 9000), c(0, 500, 601, 100, 9000), SPECK], limits({ minSystemWidthRatio: 0.6, maxSystemWidthRatio: 0.6 }), [[0, 100, 600, 100]]),
  of('L10', 'a minimum width above the maximum width gives no system', MIXED, limits({ minSystemWidthRatio: 0.8, maxSystemWidthRatio: 0.6 }), []),
  of('L11', 'a height exactly at the minimum height stays', [c(0, 100, 900, 50, 9000), SPECK], limits({ minSystemHeightRatio: 0.05 }), [[0, 100, 900, 50]]),
  of('L12', 'a tiny box one pixel under the minimum height is rejected although it has the full width', [c(0, 100, 900, 49, 9000), SPECK], limits({ minSystemHeightRatio: 0.05 }), []),
  of('L13', 'a height exactly at the maximum height stays', [c(0, 100, 900, 300, 9000), SPECK], limits({ maxSystemHeightRatio: 0.3 }), [[0, 100, 900, 300]]),
  of('L14', 'a tall box one pixel above the maximum height is rejected', [c(0, 100, 900, 301, 9000), SPECK], limits({ maxSystemHeightRatio: 0.3 }), []),
  of('L15', 'a rejected page frame still sets the area threshold; only the full-width rule then takes a system', [c(0, 0, 1000, 1000, 90000), c(100, 100, 800, 100, 900), c(100, 600, 600, 100, 880)], limits({ maxSystemHeightRatio: 0.9 }), [[100, 100, 800, 100]], SQUARE, 'DET-031 DET-005'),
  of('L16', 'on a portrait bitmap the height ratio uses the bitmap height', [c(0, 100, 900, 700, 9000), SPECK], limits({ maxSystemHeightRatio: 0.5 }), [[0, 100, 900, 700]], { width: 1000, height: 1400 }),
  of('L17', 'on a landscape bitmap the width ratio uses the bitmap width', [c(0, 100, 840, 100, 9000), c(0, 300, 841, 100, 9000), SPECK], limits({ maxSystemWidthRatio: 0.6 }), [[0, 100, 840, 100]], { width: 1400, height: 1000 }),
  of('L18', 'without a minimum width a tall narrow component is taken by its area and a speck is not', [c(10, 0, 10, 900, 9000), c(0, 950, 1, 1, 1)], limits({ minSystemWidthRatio: 0 }), [[10, 0, 10, 900]], SQUARE, 'DET-031 DET-006'),
  of('L19', 'a box of the full height stays with a maximum height of 1', [c(0, 0, 900, 1000, 9000), SPECK], limits({ maxSystemHeightRatio: 1, maxSystemWidthRatio: 1 }), [[0, 0, 900, 1000]]),
  of('L20', 'a component rejected by a limit still takes part in the area threshold', [c(0, 100, 700, 100, 500), c(0, 300, 700, 100, 480), c(0, 500, 700, 600, 90000)], limits({ maxSystemHeightRatio: 0.5 }), [], SQUARE, 'DET-031 DET-005'),
  of('L21', 'a ratio on an uneven bitmap: 420 of 1400 is exactly 0.3', [c(0, 100, 900, 420, 9000), SPECK], limits({ maxSystemHeightRatio: 0.3 }), [[0, 100, 900, 420]], { width: 1000, height: 1400 }),
  of('L22', 'after filtering the order stays top to bottom, then left to right', [c(400, 600, 600, 100, 9000), c(400, 100, 600, 100, 9000), c(0, 100, 600, 100, 9000), c(0, 300, 600, 500, 9000), SPECK], limits({ maxSystemHeightRatio: 0.2 }), [[0, 100, 600, 100], [400, 100, 600, 100], [400, 600, 600, 100]], SQUARE, 'DET-031 DET-009'),
  of('L23', 'no components give no system under any limit', [], limits({ maxSystemWidthRatio: 0.9, minSystemHeightRatio: 0.1, maxSystemHeightRatio: 0.2 }), [], SQUARE, 'DET-031 DET-005'),
  of('L24', 'a single component (threshold 0) above the maximum height is rejected', [c(0, 0, 900, 500, 9000)], limits({ maxSystemHeightRatio: 0.4 }), []),
  of('L25', 'a height within the limits does not save a component under the minimum width', [c(0, 100, 499, 100, 9000), SPECK], limits({ minSystemHeightRatio: 0.05, maxSystemHeightRatio: 0.2 }), [], SQUARE, 'DET-031 DET-007'),
];
