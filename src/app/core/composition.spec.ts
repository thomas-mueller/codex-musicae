import { describe, expect, it } from 'vitest';

import { composeSlide, pictureWidth, pageComposition } from './composition';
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

  it('SLD-009 overlays are full-width, sorted by y and do not overlap', () => {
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
    expect(composeSlide(plan, systems, pages).slideArea).toBeUndefined();
  });

  it('SLD-029 the picture is as wide as the stage at the scale of the slide, at least as wide as the slide', () => {
    const { plan } = wideComposeCases[0]!;
    expect(pictureWidth(plan, 900, 1.5)).toBe(600);
    expect(pictureWidth(plan, 1200, 1.5)).toBe(800);
    expect(pictureWidth(plan, 1200, 0)).toBe(600);
  });
});

describe('pageComposition', () => {
  it('ORG-046 a page is one content lying where it is', () => {
    const page = { x: 0, y: 0, width: 600, height: 800 };
    expect(pageComposition(3, { width: 600, height: 800 })).toMatchObject({
      width: 600,
      height: 800,
      contents: [{ pageIndex: 3, source: page, dest: page }],
      overlays: [],
    });
  });
});
