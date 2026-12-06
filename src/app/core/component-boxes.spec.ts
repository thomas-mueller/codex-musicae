// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { componentBoxCap, componentBoxRects, retainComponentBoxes } from './component-boxes';
import { componentBoxCapCases, retainBoxCases } from './fixtures/component-boxes.cases';

describe('componentBoxCap', () => {
  for (const c of componentBoxCapCases) {
    it(`DET-034 ${c.id}: ${c.name}`, () => {
      expect(componentBoxCap(c.pages, c.perPage, c.perDocument)).toBe(c.expected);
    });
  }
});

describe('retainComponentBoxes', () => {
  for (const c of retainBoxCases) {
    it(`DET-034 ${c.id}: ${c.name}`, () => {
      const packed = retainComponentBoxes(c.components, c.bitmap, c.page, c.cap);
      expect(componentBoxRects(packed).map((r) => [r.x, r.y, r.width, r.height])).toEqual(c.expected);
    });
  }

  it('DET-034 takes four numbers per box and does not modify its input', () => {
    const input = [{ rect: { x: 0, y: 0, width: 2, height: 2 }, area: 1 }, { rect: { x: 4, y: 4, width: 2, height: 2 }, area: 3 }];
    const copy = structuredClone(input);
    expect(retainComponentBoxes(input, { width: 10, height: 10 }, { width: 10, height: 10 }, 5)).toHaveLength(8);
    expect(input).toEqual(copy);
  });
});
