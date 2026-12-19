// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { composeSlide, pictureHeight, pictureWidth, pageComposition, slidesAround } from './composition';
import type { Rect, Size } from './geometry';
import type { SlidePlan, SystemGeom } from './slides';
import { composeSlideCases, wideComposeCases } from './fixtures/composition.cases';
import { caseTitle, expectCloseDeep } from '../../testing/expect-close-deep';

const EPS = 1e-9;

describe('composeSlide', () => {
  for (const c of composeSlideCases) {
    it(caseTitle(c, 'SLD-007'), () => {
      expectCloseDeep(composeSlide(c.plan, c.systems, c.pages), c.expected);
    });
  }

  it('SLD-008 dest has the size of source and sources lie inside their page', () => {
    for (const c of composeSlideCases) {
      for (const content of composeSlide(c.plan, c.systems, c.pages).contents) {
        const page = c.pages[content.pageIndex];
        expect(content.dest.width).toBeCloseTo(content.source.width, 9);
        expect(content.dest.height).toBeCloseTo(content.source.height, 9);
        expect(content.source.x).toBeGreaterThanOrEqual(-EPS);
        expect(content.source.y).toBeGreaterThanOrEqual(-EPS);
        expect(content.source.x + content.source.width).toBeLessThanOrEqual((page?.width ?? 0) + EPS);
        expect(content.source.y + content.source.height).toBeLessThanOrEqual((page?.height ?? 0) + EPS);
      }
    }
  });

  it('SLD-029 overlays are full-width, sorted by y and do not overlap', () => {
    for (const c of composeSlideCases) {
      const { overlays } = composeSlide(c.plan, c.systems, c.pages);
      let end = -Infinity;
      for (const o of overlays) {
        expect(o.x).toBe(0);
        expect(o.width).toBeCloseTo(c.plan.width, 9);
        expect(o.y).toBeGreaterThanOrEqual(end - EPS);
        end = o.y + o.height;
      }
    }
  });
});

describe('composeSlide in a wider picture', () => {
  for (const c of wideComposeCases) {
    it(`SLD-029 ${c.id}: ${c.name}`, () => {
      expect(composeSlide(c.plan, c.systems, c.pages, c.picture)).toEqual(c.expected);
    });
  }

  it('SLD-029 a stage that is not wider than the slide leaves the picture as it is', () => {
    const { plan, systems, pages } = wideComposeCases[0]!;
    expect(composeSlide(plan, systems, pages, plan.width - 1)).toEqual(composeSlide(plan, systems, pages));
  });

  it('SLD-029 the picture is as wide as the stage at the scale of the slide, at least as wide as the slide', () => {
    const { plan } = wideComposeCases[0]!;
    expect(pictureWidth(plan, 900, 1.5)).toBe(600);
    expect(pictureWidth(plan, 1200, 1.5)).toBe(800);
    expect(pictureWidth(plan, 1200, 0)).toBe(600);
  });
});

describe('pageComposition', () => {
  it('ANN-062 a page is one content lying where it is', () => {
    const page = { x: 0, y: 0, width: 600, height: 800 };
    expect(pageComposition(3, { width: 600, height: 800 })).toMatchObject({
      width: 600,
      height: 800,
      contents: [{ pageIndex: 3, source: page, dest: page }],
      overlays: [],
    });
  });
});

/**
 * SLD-037: slides of one system each, 200 high and 1000 wide: system 1 on page 0 at y 400; systems 2, 3 and 4 on page 1 at
 * y 100, 1000 and 1400. Pages are 1000 x 2000.
 */
describe('composeSlide with neighboring slides', () => {
  const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });
  const pages: Size[] = [{ width: 1000, height: 2000 }, { width: 1000, height: 2000 }];
  const placeOf = [[0, 400], [1, 100], [1, 1000], [1, 1400]] as const;
  const systems: SystemGeom[] = placeOf.map(([pageIndex, y], i) => ({ index: i + 1, pageIndex, box: rect(0, y, 1000, 200), padded: rect(0, y, 1000, 200) }));
  const slide = (system: number, height: number): SlidePlan => ({
    entryStart: system - 1, entryEnd: system - 1, width: 1000, height, stackHeight: 200, enlarged: false,
    regions: [{ pageIndex: placeOf[system - 1]![0], firstSystem: system, lastSystem: system, area: systems[system - 1]!.padded, entryStart: system - 1, entryEnd: system - 1 }],
  });
  /** The slides of the given systems in this order; the one at `index` is composed. */
  const compose = (order: number[], index: number, height: number, options: { wanted?: number; height?: number } = {}) => {
    const slides = order.map((n) => slide(n, height));
    return composeSlide(slides[index]!, systems, pages, options.wanted ?? 1000, { around: slidesAround(slides, index), ...(options.height === undefined ? {} : { height: options.height }) });
  };
  const pieces = (composition: ReturnType<typeof compose>, kind: string) => composition.contents.filter((c) => c.kind === kind).map(({ pageIndex, source, dest }) => ({ pageIndex, source, dest }));

  it('SLD-037 above the first slide and below the last one the PDF area fills the space', () => {
    const only = compose([2], 0, 600);
    expect(pieces(only, 'filler-top')).toEqual([{ pageIndex: 1, source: rect(0, 0, 1000, 100), dest: rect(0, 100, 1000, 100) }]); // the page ends 100 above
    expect(pieces(only, 'filler-bottom')).toEqual([{ pageIndex: 1, source: rect(0, 300, 1000, 200), dest: rect(0, 400, 1000, 200) }]);
  });

  it('SLD-037 the slide before on another page: its last region, cut to the space, is taken as it was shown there; dimmed', () => {
    const composition = compose([1, 2], 1, 600); // 200 above and below system 2
    expect(pieces(composition, 'neighbor-top')).toEqual([{ pageIndex: 0, source: rect(0, 400, 1000, 200), dest: rect(0, 0, 1000, 200) }]);
    expect(composition.overlays[0]).toEqual(rect(0, 0, 1000, 200));
  });

  it('SLD-037 the slide before or after on the same page: the page continues as it would for this slide, dimmed', () => {
    const composition = compose([2, 3, 4], 1, 600); // system 3 at y 1000; 2 before it, 4 after, all on page 1
    expect(pieces(composition, 'neighbor-top')).toEqual([{ pageIndex: 1, source: rect(0, 800, 1000, 200), dest: rect(0, 0, 1000, 200) }]); // not the padded area of system 2
    expect(pieces(composition, 'neighbor-bottom')).toEqual([{ pageIndex: 1, source: rect(0, 1200, 1000, 200), dest: rect(0, 400, 1000, 200) }]);
    expect(composition.overlays).toEqual([rect(0, 0, 1000, 200), rect(0, 400, 1000, 200)]);
  });

  it('SLD-037 where the page ends before the space is full, the rest stays empty when no slide is left', () => {
    const composition = compose([2, 3], 1, 2400); // 1100 above system 3 (y 1000): the page gives 1000
    expect(pieces(composition, 'neighbor-top')).toEqual([{ pageIndex: 1, source: rect(0, 0, 1000, 1000), dest: rect(0, 100, 1000, 1000) }]);
    expect(pieces(composition, 'filler-top')).toEqual([]);
  });

  it('SLD-037 after a jump the neighbors are the systems played before and after, not those next to it in print', () => {
    // playing order: system 4, then 3, then 2; all on page 1, so print would put system 2 above and 4 below system 3
    const composition = compose([4, 3, 2], 1, 600);
    expect(pieces(composition, 'neighbor-top')).toEqual([{ pageIndex: 1, source: rect(0, 1400, 1000, 200), dest: rect(0, 0, 1000, 200) }]);
    expect(pieces(composition, 'neighbor-bottom')).toEqual([{ pageIndex: 1, source: rect(0, 100, 1000, 200), dest: rect(0, 400, 1000, 200) }]);
  });

  it('SLD-037 a neighbor on another page shorter than the space is followed by the PDF area above it', () => {
    const composition = compose([1, 2], 1, 1000); // 400 above: system 1 (200), then the page above it
    expect(pieces(composition, 'neighbor-top')).toEqual([{ pageIndex: 0, source: rect(0, 400, 1000, 200), dest: rect(0, 200, 1000, 200) }]);
    expect(pieces(composition, 'filler-top')).toEqual([{ pageIndex: 0, source: rect(0, 200, 1000, 200), dest: rect(0, 0, 1000, 200) }]);
  });

  it('SLD-037 a neighbor taller than the space is cut at its end next to the stack', () => {
    const tall = { ...slide(1, 500), stackHeight: 600, regions: [{ ...slide(1, 500).regions[0]!, area: rect(0, 400, 1000, 600) }] };
    const current = slide(2, 500); // 150 above
    const composition = composeSlide(current, systems, pages, 1000, { around: slidesAround([tall, current], 1) });
    expect(pieces(composition, 'neighbor-top')).toEqual([{ pageIndex: 0, source: rect(0, 850, 1000, 150), dest: rect(0, 0, 1000, 150) }]);
  });

  it('SLD-029 SLD-037 in a wider picture the neighbors continue sideways and are dimmed over the whole picture', () => {
    const wide = compose([1, 2], 1, 600, { wanted: 1400 });
    expect(pieces(wide, 'neighbor-top')[0]).toEqual({ pageIndex: 0, source: rect(0, 400, 1000, 200), dest: rect(200, 0, 1000, 200) });
    expect(wide.overlays[0]).toEqual(rect(0, 0, 1400, 200));
  });

  it('SLD-038 a picture higher than the slide has the stack in the middle and its whole height filled with the neighbors', () => {
    const composition = compose([1, 2, 3], 1, 600, { height: 1000 }); // 400 above and below system 2
    expect([composition.height, composition.stackTop]).toEqual([1000, 400]);
    expect(pieces(composition, 'neighbor-top')).toEqual([
      { pageIndex: 0, source: rect(0, 400, 1000, 200), dest: rect(0, 200, 1000, 200) },
    ]);
    expect(pieces(composition, 'neighbor-bottom')).toEqual([{ pageIndex: 1, source: rect(0, 300, 1000, 400), dest: rect(0, 600, 1000, 400) }]);
    const covered = composition.contents.map((c) => [c.dest.y, c.dest.y + c.dest.height] as const).sort((x, y) => x[0] - y[0]);
    covered.forEach(([start], i) => expect(i === 0 ? start : start).toBeGreaterThanOrEqual(i === 0 ? 0 : covered[i - 1]![1] - 1e-9));
  });

  it('SLD-038 a picture not higher than the slide leaves it as it is', () => {
    const plan = slide(2, 600);
    expect(composeSlide(plan, systems, pages, 1000, { height: 500 })).toEqual(composeSlide(plan, systems, pages));
  });

  it('SLD-038 the picture is as high as the stage at the scale of the slide, at least as high as the slide', () => {
    const plan = slide(2, 600);
    expect(pictureHeight(plan, 900, 1.5)).toBe(600);
    expect(pictureHeight(plan, 1200, 1.5)).toBe(800);
    expect(pictureHeight(plan, 1200, 0)).toBe(600);
  });

  it('SLD-037 without neighbors the space shows the PDF areas as before', () => {
    const plan = slide(2, 600);
    expect(composeSlide(plan, systems, pages, 1000, { around: { before: [], after: [] } })).toEqual(composeSlide(plan, systems, pages));
  });

  it('SLD-037 the neighbors are read nearest first and no further than needed', () => {
    const slides = [1, 2, 3].map((n) => slide(n, 600));
    let read = 0;
    const counted = { before: { *[Symbol.iterator]() { for (let i = 1; i >= 0; i--) { read++; yield slides[i]!; } } }, after: [] };
    composeSlide(slides[2]!, systems, pages, 1000, { around: counted });
    expect(read).toBe(1);
  });
});
