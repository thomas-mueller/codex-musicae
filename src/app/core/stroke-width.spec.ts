// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { CROSSHAIR_BELOW_PX, cursorCases, FALLBACK, storedWidthCases, V1_WIDTHS, widthRange } from './fixtures/stroke-width.cases';
import { cursorShape, storedWidthPt } from './stroke-width';

describe('cursorShape', () => {
  for (const c of cursorCases) {
    it(`ANN-046 ${c.id}: ${c.name}`, () => {
      expect(cursorShape(c.widthPt, c.pxPerPt, CROSSHAIR_BELOW_PX)).toEqual(c.expected);
    });
  }
});

describe('storedWidthPt', () => {
  for (const c of storedWidthCases) {
    it(`ANN-024 ${c.id}: ${c.name}`, () => {
      expect(storedWidthPt(c.stored, V1_WIDTHS, widthRange, FALLBACK)).toBe(c.expected);
    });
  }
});
