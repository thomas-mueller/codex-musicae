// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { MAPPING, sizeCases, STYLE, weightCases } from './fixtures/system-number.cases';
import { numberFontSize, numberFontWeight } from './system-number';

describe('numberFontWeight', () => {
  for (const c of weightCases) {
    it(`ORG-030 ${c.id}: ${c.name}`, () => {
      expect(numberFontWeight(c.box, MAPPING)).toBe(c.expected);
    });
  }
});

describe('numberFontSize', () => {
  for (const c of sizeCases) {
    it(`ORG-031 ${c.id}: ${c.name}`, () => {
      expect(numberFontSize(c.box, c.scale, c.digits, STYLE)).toBeCloseTo(c.expected, 9);
    });
  }
});
