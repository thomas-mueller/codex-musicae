/**
 * Fixtures: core/marker-layout
 * Requirements: MRK-030, MRK-035
 * Expected values were derived by hand from the requirements. Page 400 x 300, gap 4: each side has 196 and rows of up to 192.
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { LayoutItem } from '../marker-layout';
import type { Point, Size } from '../geometry';

export const PAGE: Size = { width: 400, height: 300 };
export const GAP = 4;

const item = (key: string, side: 'left' | 'right', centerY: number, width: number, height: number): LayoutItem =>
  ({ key, side, centerY, width, height });

export const layoutCases: ReadonlyArray<{
  id: string; req: string; name: string; items: LayoutItem[]; expected: Record<string, Point>;
}> = [
  { id: 'P01', req: 'MRK-035', name: 'one chip at each edge, centered on its system',
    items: [item('a', 'left', 100, 50, 20), item('b', 'right', 100, 50, 20)],
    expected: { a: { x: 4, y: 90 }, b: { x: 346, y: 90 } } },
  { id: 'P02', req: 'MRK-035', name: 'marks of one system side by side, from their edge inward',
    items: [item('a', 'left', 100, 50, 20), item('b', 'left', 100, 30, 20), item('c', 'right', 100, 40, 20), item('d', 'right', 100, 40, 20)],
    expected: { a: { x: 4, y: 90 }, b: { x: 58, y: 90 }, c: { x: 356, y: 90 }, d: { x: 312, y: 90 } } },
  { id: 'P03', req: 'MRK-030', name: 'chips that do not fit side by side take a further row; the group stays centered',
    items: [item('a', 'left', 100, 120, 20), item('b', 'left', 100, 120, 20)],
    expected: { a: { x: 4, y: 78 }, b: { x: 4, y: 102 } } },
  { id: 'P04', req: 'MRK-035', name: 'a lower chip in a row is centered on the higher one',
    items: [item('a', 'left', 100, 50, 30), item('b', 'left', 100, 50, 20)],
    expected: { a: { x: 4, y: 85 }, b: { x: 58, y: 90 } } },
  { id: 'P05', req: 'MRK-030', name: 'a tall chip pushes the group of the next system down',
    items: [item('a', 'left', 100, 100, 80), item('b', 'left', 130, 100, 20)],
    expected: { a: { x: 4, y: 60 }, b: { x: 4, y: 144 } } },
  { id: 'P06', req: 'MRK-030', name: 'a chip at the top of the page stays on it',
    items: [item('a', 'right', 5, 50, 40)], expected: { a: { x: 346, y: 0 } } },
  { id: 'P07', req: 'MRK-030', name: 'at the bottom the groups move up again',
    items: [item('a', 'left', 270, 100, 40), item('b', 'left', 295, 100, 40)],
    expected: { a: { x: 4, y: 216 }, b: { x: 4, y: 260 } } },
  { id: 'P08', req: 'MRK-030', name: 'groups taller than the page together run past the bottom without overlap',
    items: [item('a', 'left', 50, 100, 200), item('b', 'left', 250, 100, 200)],
    expected: { a: { x: 4, y: 0 }, b: { x: 4, y: 204 } } },
];
