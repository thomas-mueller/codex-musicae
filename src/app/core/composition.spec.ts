// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { composeSlide, pictureWidth, pageComposition, slidesAround } from './composition';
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

/** SLD-008: three slides of one system each on one page 1000 x 2000; the systems are 200 high at y 400, 700 and 1000. */
describe('composeSlide with neighboring slides', () => {
  const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });
  const pages: Size[] = [{ width: 1000, height: 2000 }];
  const systems: SystemGeom[] = [400, 700, 1000].map((y, i) => ({ index: i + 1, pageIndex: 0, box: rect(0, y, 1000, 200), padded: rect(0, y, 1000, 200) }));
  const slide = (system: number, height: number): SlidePlan => ({
    entryStart: system - 1, entryEnd: system - 1, width: 1000, height, stackHeight: 200, enlarged: false,
    regions: [{ pageIndex: 0, firstSystem: system, lastSystem: system, area: systems[system - 1]!.padded, entryStart: system - 1, entryEnd: system - 1 }],
  });
  const compose = (height: number, index: number, wanted = 1000) => {
    const slides = [1, 2, 3].map((n) => slide(n, height));
    return composeSlide(slides[index]!, systems, pages, wanted, slidesAround(slides, index));
  };
  const pieces = (composition: ReturnType<typeof compose>, kind: string) => composition.contents.filter((c) => c.kind === kind).map(({ source, dest }) => ({ source, dest }));

  it('SLD-037 the space above shows the end of the previous slide, the space below the start of the next one, dimmed', () => {
    const middle = compose(600, 1); // 200 above and below
    expect(pieces(middle, 'neighbor-top')).toEqual([{ source: rect(0, 400, 1000, 200), dest: rect(0, 0, 1000, 200) }]);
    expect(pieces(middle, 'neighbor-bottom')).toEqual([{ source: rect(0, 1000, 1000, 200), dest: rect(0, 400, 1000, 200) }]);
    expect(middle.contents.some((c) => c.kind === 'filler-top' || c.kind === 'filler-bottom')).toBe(false);
    expect(middle.overlays).toEqual([rect(0, 0, 1000, 200), rect(0, 400, 1000, 200)]);
  });

  it('SLD-037 before the first slide the top shows the PDF area above it, after the last slide the bottom the PDF area below it', () => {
    const first = compose(600, 0);
    expect(pieces(first, 'filler-top')).toEqual([{ source: rect(0, 200, 1000, 200), dest: rect(0, 0, 1000, 200) }]);
    expect(pieces(first, 'neighbor-bottom')).toHaveLength(1);
    const last = compose(600, 2);
    expect(pieces(last, 'filler-bottom')).toEqual([{ source: rect(0, 1200, 1000, 200), dest: rect(0, 400, 1000, 200) }]);
    expect(pieces(last, 'neighbor-top')).toHaveLength(1);
  });

  it('SLD-037 a neighbor shorter than the space is followed by the slide before it, then by the PDF area above the last piece', () => {
    const third = compose(1000, 2); // 400 above: slide 2 (200), slide 1 (200)
    expect(pieces(third, 'neighbor-top')).toEqual([
      { source: rect(0, 700, 1000, 200), dest: rect(0, 200, 1000, 200) },
      { source: rect(0, 400, 1000, 200), dest: rect(0, 0, 1000, 200) },
    ]);
    const second = compose(1000, 1); // 400 above: slide 1 (200), then the PDF above slide 1
    expect(pieces(second, 'neighbor-top')).toEqual([{ source: rect(0, 400, 1000, 200), dest: rect(0, 200, 1000, 200) }]);
    expect(pieces(second, 'filler-top')).toEqual([{ source: rect(0, 200, 1000, 200), dest: rect(0, 0, 1000, 200) }]);
    expect(second.overlays[0]).toEqual(rect(0, 200, 1000, 200));
  });

  it('SLD-037 a neighbor taller than the space is cut at its end next to the stack', () => {
    const slides = [slide(1, 500), { ...slide(2, 500), stackHeight: 200 }];
    const tall: SlidePlan = { ...slides[0]!, stackHeight: 600, regions: [{ ...slides[0]!.regions[0]!, area: rect(0, 400, 1000, 600) }] };
    const composition = composeSlide(slides[1]!, systems, pages, 1000, slidesAround([tall, slides[1]!], 1)); // 150 above
    expect(pieces(composition, 'neighbor-top')).toEqual([{ source: rect(0, 850, 1000, 150), dest: rect(0, 0, 1000, 150) }]);
  });

  it('SLD-037 SLD-029 in a wider picture the neighbors continue sideways and are dimmed over the whole picture', () => {
    const wide = compose(600, 1, 1400);
    expect(pieces(wide, 'neighbor-top')[0]).toEqual({ source: rect(0, 400, 1000, 200), dest: rect(200, 0, 1000, 200) });
    expect(wide.overlays).toEqual([rect(0, 0, 1400, 200), rect(0, 400, 1400, 200)]);
  });

  it('SLD-037 without neighbors the space shows the PDF areas as before', () => {
    const plan = slide(2, 600);
    expect(composeSlide(plan, systems, pages, 1000, { before: [], after: [] })).toEqual(composeSlide(plan, systems, pages));
  });

  it('SLD-037 the neighbors are read nearest first and no further than needed', () => {
    const slides = [1, 2, 3].map((n) => slide(n, 600));
    let read = 0;
    const counted = { before: { *[Symbol.iterator]() { for (let i = 1; i >= 0; i--) { read++; yield slides[i]!; } } }, after: [] };
    composeSlide(slides[2]!, systems, pages, 1000, counted);
    expect(read).toBe(1);
  });
});
