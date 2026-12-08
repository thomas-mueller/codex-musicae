// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { slideAreas } from './slide-highlight';
import type { SlidePlan } from './slides';

/** A slide made of the pieces `[page, first system, last system]`. */
const slide = (...pieces: [number, number, number][]): SlidePlan => ({
  entryStart: 0, entryEnd: 0, width: 100, height: 100, stackHeight: 50, enlarged: false,
  regions: pieces.map(([pageIndex, firstSystem, lastSystem]) => ({
    pageIndex, firstSystem, lastSystem, entryStart: 0, entryEnd: 0, area: { x: 0, y: firstSystem * 100, width: 100, height: (lastSystem - firstSystem + 1) * 90 },
  })),
});
const written = (slides: SlidePlan[], pages = 2) =>
  slideAreas(slides, pages, 2).map((areas) => areas.map((a) => `${a.firstSystem}-${a.lastSystem} ${a.slides.join(',')} c${a.color}`));

describe('slideAreas', () => {
  it('ORG-061 one area per slide, the colors alternating by slide number', () => {
    expect(written([slide([0, 1, 2]), slide([0, 3, 4]), slide([1, 5, 6])])).toEqual([['1-2 1 c0', '3-4 2 c1'], ['5-6 3 c0']]);
  });

  it('ORG-061 a slide in several pieces, also over two pages, has all of them in its color', () => {
    expect(written([slide([0, 1, 1]), slide([0, 2, 2], [1, 3, 3])])).toEqual([['1-1 1 c0', '2-2 2 c1'], ['3-3 2 c1']]);
  });

  it('ORG-062 slides made of exactly the same systems are one, in the color of the first', () => {
    expect(written([slide([0, 1, 2]), slide([0, 3, 4]), slide([0, 1, 2])], 1)).toEqual([['1-2 1,3 c0', '3-4 2 c1']]);
  });

  it('ORG-062 slides that share only some systems are marked each', () => {
    expect(written([slide([0, 1, 3]), slide([0, 2, 3]), slide([0, 1, 3], [0, 5, 5])], 1)).toEqual([
      ['1-3 1 c0', '2-3 2 c1', '1-3 3 c0', '5-5 3 c0'],
    ]);
  });

  it('ORG-061 no slides, no areas', () => {
    expect(written([])).toEqual([[], []]);
  });
});
