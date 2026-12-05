// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { limitCases } from './fixtures/system-limits.cases';
import { selectSystems, withinSizeLimits } from './system-selection';
import type { SelectionParams } from './system-selection';
import { caseTitle } from '../../testing/expect-close-deep';

describe('selectSystems with size limits', () => {
  for (const c of limitCases) {
    it(caseTitle(c, c.req), () => {
      const result = selectSystems(c.components, c.bitmap, c.bitmap, c.params);
      expect(result.map((r) => [r.x, r.y, r.width, r.height])).toEqual(c.expected);
    });
  }
});

describe('withinSizeLimits', () => {
  const bitmap = { width: 1000, height: 2000 };
  const params: SelectionParams = { minSystemWidthRatio: 0.5, fullWidthSystemRatio: 0.75, maxSystemWidthRatio: 0.8, minSystemHeightRatio: 0.1, maxSystemHeightRatio: 0.2 };

  it('DET-031 each limit is inclusive', () => {
    expect(withinSizeLimits(800, 200, bitmap, params)).toBe(true);
    expect(withinSizeLimits(800, 400, bitmap, params)).toBe(true);
  });

  it('DET-031 one pixel outside a limit is rejected', () => {
    expect(withinSizeLimits(801, 300, bitmap, params)).toBe(false);
    expect(withinSizeLimits(700, 199, bitmap, params)).toBe(false);
    expect(withinSizeLimits(700, 401, bitmap, params)).toBe(false);
  });

  it('DET-031 DET-007 the minimum width is not judged here', () => {
    expect(withinSizeLimits(1, 300, bitmap, params)).toBe(true);
  });
});
