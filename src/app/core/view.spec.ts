// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  clampPanCases,
  fitScaleCases,
  layoutPagesCases,
  orgZoomLimitsCases,
  pageAtOffsetCases,
  pinchViewCases,
  scrollAfterZoomCases,
  tilesCoveringCases,
  zoomAroundCases,
} from './fixtures/view.cases';
import { clampPan, fitScale, layoutPages, orgZoomLimits, pageAtOffset, scrollAfterZoom, tilesCovering, widenLimits, zoomAround, spansInView } from './view';

const DIGITS = 9;

describe('fitScale', () => {
  for (const c of fitScaleCases) {
    it(`${c.req} ${c.id}: ${c.mode}`, () => {
      expect(fitScale(c.content, c.viewport, c.mode)).toBeCloseTo(c.expected, DIGITS);
    });
  }
});

describe('orgZoomLimits', () => {
  for (const c of orgZoomLimitsCases) {
    it(`${c.req} ${c.id}`, () => {
      const limits = orgZoomLimits(c.page, c.viewport, c.maxZoom);
      expect(limits.min).toBeCloseTo(c.expected.min, DIGITS);
      expect(limits.max).toBeCloseTo(c.expected.max, DIGITS);
    });
  }
});

describe('scrollAfterZoom', () => {
  for (const c of scrollAfterZoomCases) {
    it(`${c.req} ${c.id}`, () => {
      const result = scrollAfterZoom(c.scroll, c.anchor, c.oldZoom, c.newZoom);
      expect(result.x).toBeCloseTo(c.expected.x, DIGITS);
      expect(result.y).toBeCloseTo(c.expected.y, DIGITS);
    });
  }
});

describe('layoutPages', () => {
  for (const c of layoutPagesCases) {
    it(`${c.req} ${c.id}`, () => {
      const layout = layoutPages(c.sizes, c.scale, c.gap);
      expect(layout).toHaveLength(c.expected.length);
      for (const [i, want] of c.expected.entries()) {
        const got = layout[i];
        expect(got?.top).toBeCloseTo(want.top, DIGITS);
        expect(got?.height).toBeCloseTo(want.height, DIGITS);
        expect(got?.width).toBeCloseTo(want.width, DIGITS);
      }
    });
  }
});

describe('pageAtOffset', () => {
  for (const c of pageAtOffsetCases) {
    it(`${c.req} ${c.id}: y=${c.y}`, () => {
      const source = layoutPagesCases.find((l) => l.id === c.layoutFrom);
      expect(source).toBeDefined();
      expect(pageAtOffset(source!.expected, c.y, c.gap)).toBe(c.expected);
    });
  }
});

describe('clampPan', () => {
  for (const c of clampPanCases) {
    it(`${c.req} ${c.id}`, () => {
      const view = clampPan(c.view, c.fitted);
      expect(view.zoom).toBeCloseTo(c.expected.zoom, DIGITS);
      expect(view.panX).toBeCloseTo(c.expected.panX, DIGITS);
      expect(view.panY).toBeCloseTo(c.expected.panY, DIGITS);
    });
  }
});

describe('zoomAround', () => {
  for (const c of zoomAroundCases) {
    it(`${c.req} ${c.id}: ${c.name}`, () => {
      const view = zoomAround(c.view, c.factor, c.anchor, c.limits, c.fitted, c.viewport);
      expect(view.zoom).toBeCloseTo(c.expected.zoom, DIGITS);
      expect(view.panX).toBeCloseTo(c.expected.panX, DIGITS);
      expect(view.panY).toBeCloseTo(c.expected.panY, DIGITS);
    });
  }
});

describe('zoomAround with a moving anchor (pinch)', () => {
  for (const c of pinchViewCases) {
    it(`${c.req} ${c.id}: ${c.name}`, () => {
      const view = zoomAround(c.view, c.factor, c.anchor, { min: 1, max: 4 }, { width: 800, height: 400 }, { width: 800, height: 600 }, c.move);
      expect(view.zoom).toBeCloseTo(c.expected.zoom, DIGITS);
      expect(view.panX).toBeCloseTo(c.expected.panX, DIGITS);
      expect(view.panY).toBeCloseTo(c.expected.panY, DIGITS);
    });
  }
});

describe('widenLimits', () => {
  it('ORG-058 reaches values outside the limits and keeps the limits otherwise', () => {
    expect(widenLimits({ min: 0.5, max: 4 }, 0.25, 6)).toEqual({ min: 0.25, max: 6 });
    expect(widenLimits({ min: 0.5, max: 4 }, 1, 2)).toEqual({ min: 0.5, max: 4 });
  });
});

describe('tilesCovering', () => {
  for (const c of tilesCoveringCases) {
    it(`NFR-007 ${c.id}: ${c.name}`, () => {
      const tiles = tilesCovering(c.visible, c.content, c.tileSize);
      expect(tiles).toHaveLength(c.expected.length);
      for (const [i, want] of c.expected.entries()) {
        const got = tiles[i];
        expect(got?.x).toBeCloseTo(want.x, DIGITS);
        expect(got?.y).toBeCloseTo(want.y, DIGITS);
        expect(got?.width).toBeCloseTo(want.width, DIGITS);
        expect(got?.height).toBeCloseTo(want.height, DIGITS);
      }
    });
  }
});

describe('spansInView', () => {
  const spans = [0, 100, 200, 300].map((top) => ({ top, height: 80 }));

  it('ORG-057 lists the spans whose middle lies in the view', () => {
    expect(spansInView(spans, { top: 30, height: 200 })).toEqual([0, 1]);
    expect(spansInView(spans, { top: 50, height: 200 })).toEqual([1, 2]);
  });

  it('ORG-057 a view without any middle lists the spans it overlaps', () => {
    expect(spansInView(spans, { top: 150, height: 20 })).toEqual([1]);
    expect(spansInView(spans, { top: 185, height: 10 })).toEqual([]);
  });
});
