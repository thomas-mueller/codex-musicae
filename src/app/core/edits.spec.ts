import { describe, expect, it } from 'vitest';

import { jumpColorCases, MIXED_MARKS, MIXED_VIEW, VIEW_COUNTS } from './fixtures/edits.cases';
import { jumpColorIndex, junctionView } from './edits';

describe('junctionView', () => {
  it('MRK-001 shows right sides as junction k, left sides as junction k-1, and nothing without a V1 form', () => {
    expect(junctionView(structuredClone(MIXED_MARKS), VIEW_COUNTS)).toStrictEqual(MIXED_VIEW);
  });
});

describe('jumpColorIndex', () => {
  for (const c of jumpColorCases) {
    it(`${c.req} ${c.id}: id ${c.jumpId} of ${c.paletteSize}`, () => {
      expect(jumpColorIndex(c.jumpId, c.paletteSize)).toBe(c.expected);
    });
  }
});
