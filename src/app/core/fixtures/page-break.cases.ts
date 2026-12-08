/**
 * Fixtures: core/slides, page-break modes
 * Requirements: SLD-023..SLD-027, SLD-035
 * Expected values were derived by hand from the rules of `buildSlides`.
 * A slide is written `entryStart-entryEnd:first-last[+first-last]`: its entry range and the systems of its regions.
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { PageBreak, SystemGeom } from '../slides';

/** One page per list: the heights of its systems' padded areas, stacked from y = 0 with `gap` between them, 940 wide. */
function pages(gap: number, ...heights: readonly (readonly number[])[]): SystemGeom[] {
  let index = 0;
  return heights.flatMap((page, pageIndex) => {
    let y = 0;
    return page.map((height) => {
      const padded = { x: 30, y, width: 940, height };
      y += height + gap;
      return { index: ++index, pageIndex, box: padded, padded };
    });
  });
}

/** n systems of height 240 with a gap of 60: m neighbors are 300 * m - 60 high. */
const even = (n: number): number[] => Array.from({ length: n }, () => 240);

export interface PageBreakCase {
  readonly id: string;
  readonly req: string;
  readonly pageBreak: PageBreak;
  readonly systems: readonly SystemGeom[];
  /** Default: all systems in print order. */
  readonly entries?: readonly number[];
  /** Positions of entries after which a slide break is met. */
  readonly breaksAfter?: readonly number[];
  /** Height of a normal slide in page units (the slide is 940 wide). */
  readonly slideHeight: number;
  readonly expected: readonly string[];
}

export const pageBreakCases: readonly PageBreakCase[] = [
  { id: 'PB01', req: 'SLD-024', pageBreak: 'off', systems: pages(60, even(3), even(3)), slideHeight: 2000, expected: ['0-5:1-3+4-6'] },
  { id: 'PB02', req: 'SLD-025', pageBreak: 'auto', systems: pages(60, even(3), even(3)), slideHeight: 2000, expected: ['0-2:1-3', '3-5:4-6'] },
  { id: 'PB03', req: 'SLD-025', pageBreak: 'auto', systems: pages(60, even(6)), slideHeight: 1200, expected: ['0-2:1-3', '3-5:4-6'] },
  { id: 'PB04', req: 'SLD-025', pageBreak: 'auto', systems: pages(60, even(4)), slideHeight: 900, expected: ['0-1:1-2', '2-3:3-4'] },
  { id: 'PB05', req: 'SLD-025', pageBreak: 'auto', systems: pages(60, even(7)), slideHeight: 900, expected: ['0-2:1-3', '3-4:4-5', '5-6:6-7'] },
  { id: 'PB06', req: 'SLD-025', pageBreak: 'auto', systems: pages(60, even(5)), slideHeight: 560, expected: ['0-1:1-2', '2-3:3-4', '4-4:5-5'] },
  { id: 'PB07', req: 'SLD-025', pageBreak: 'auto', systems: pages(60, even(4)), breaksAfter: [0], slideHeight: 900, expected: ['0-0:1-1', '1-3:2-4'] },
  { id: 'PB08', req: 'SLD-025', pageBreak: 'auto', systems: pages(60, [240, 1500, 240]), slideHeight: 900, expected: ['0-0:1-1', '1-1:2-2', '2-2:3-3'] },
  {
    id: 'PB09', req: 'SLD-025', pageBreak: 'auto', systems: pages(60, even(2), even(2)), entries: [1, 2, 3, 4, 1, 2], slideHeight: 2000,
    expected: ['0-1:1-2', '2-3:3-4', '4-5:1-2'],
  },
  { id: 'PB10', req: 'SLD-025', pageBreak: 'auto', systems: pages(60, even(3)), entries: [1, 2, 3, 1, 2, 3], slideHeight: 1000, expected: ['0-2:1-3', '3-5:1-3'] },
  { id: 'PB11', req: 'SLD-025', pageBreak: 'auto', systems: pages(60, even(3)), entries: [], slideHeight: 900, expected: [] },
  { id: 'PB12', req: 'SLD-026', pageBreak: 1, systems: pages(60, even(3), even(3)), slideHeight: 500, expected: ['0-2:1-3', '3-5:4-6'] },
  { id: 'PB13', req: 'SLD-026', pageBreak: 2, systems: pages(60, even(6)), slideHeight: 900, expected: ['0-2:1-3', '3-5:4-6'] },
  { id: 'PB14', req: 'SLD-026', pageBreak: 2, systems: pages(60, even(5)), slideHeight: 900, expected: ['0-2:1-3', '3-4:4-5'] },
  { id: 'PB15', req: 'SLD-026', pageBreak: 3, systems: pages(60, even(6)), slideHeight: 900, expected: ['0-1:1-2', '2-3:3-4', '4-5:5-6'] },
  { id: 'PB16', req: 'SLD-026', pageBreak: 4, systems: pages(60, even(6)), slideHeight: 900, expected: ['0-1:1-2', '2-3:3-4', '4-4:5-5', '5-5:6-6'] },
  { id: 'PB17', req: 'SLD-026', pageBreak: 4, systems: pages(60, even(1)), slideHeight: 900, expected: ['0-0:1-1'] },
  { id: 'PB18', req: 'SLD-026', pageBreak: 4, systems: pages(60, even(3)), slideHeight: 900, expected: ['0-0:1-1', '1-1:2-2', '2-2:3-3'] },
  { id: 'PB19', req: 'SLD-026', pageBreak: 2, systems: pages(60, [600, 100, 100, 100]), slideHeight: 900, expected: ['0-0:1-1', '1-3:2-4'] },
  {
    id: 'PB20', req: 'SLD-026', pageBreak: 4, systems: pages(0, [100, 100, 100, 500, 100, 100]), slideHeight: 900,
    expected: ['0-1:1-2', '2-2:3-3', '3-3:4-4', '4-5:5-6'],
  },
  { id: 'PB21', req: 'SLD-026', pageBreak: 2, systems: pages(60, [2000, 240, 240]), slideHeight: 900, expected: ['0-0:1-1', '1-2:2-3'] },
  {
    id: 'PB22', req: 'SLD-026', pageBreak: 2, systems: pages(60, even(6)), entries: [1, 2, 3, 4, 2, 3, 4, 5, 6], slideHeight: 900,
    expected: ['0-2:1-3', '3-3:4-6', '4-5:1-3', '6-8:4-6'],
  },
  { id: 'PB23', req: 'SLD-026', pageBreak: 2, systems: pages(60, even(6)), entries: [1, 2, 3, 2, 3, 4], slideHeight: 900, expected: ['0-4:1-3', '5-5:4-6'] },
  { id: 'PB24', req: 'SLD-026', pageBreak: 2, systems: pages(60, even(6)), entries: [1, 3], slideHeight: 900, expected: ['0-1:1-3'] },
  { id: 'PB25', req: 'SLD-026', pageBreak: 2, systems: pages(60, even(6)), entries: [5], slideHeight: 900, expected: ['0-0:4-6'] },
  {
    id: 'PB26', req: 'SLD-026', pageBreak: 1, systems: pages(60, even(2), even(2)), entries: [1, 2, 3, 1, 2, 3, 4], slideHeight: 900,
    expected: ['0-1:1-2', '2-2:3-4', '3-4:1-2', '5-6:3-4'],
  },
  { id: 'PB27', req: 'SLD-035', pageBreak: 1, systems: pages(60, even(3)), breaksAfter: [0, 1], slideHeight: 900, expected: ['0-0:1-1', '1-1:2-2', '2-2:3-3'] },
  // the two automatic parts of a page and one break of the user add up
  { id: 'PB29', req: 'SLD-035', pageBreak: 2, systems: pages(60, even(6)), breaksAfter: [0], slideHeight: 900, expected: ['0-0:1-1', '1-2:2-3', '3-5:4-6'] },
  // a break where the parts are cut anyway adds none
  { id: 'PB30', req: 'SLD-035', pageBreak: 2, systems: pages(60, even(6)), breaksAfter: [2], slideHeight: 900, expected: ['0-2:1-3', '3-5:4-6'] },
  { id: 'PB28', req: 'SLD-026', pageBreak: 3, systems: [], entries: [], slideHeight: 900, expected: [] },
];
