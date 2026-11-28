import { describe, expect, it } from 'vitest';

import { rerunParams, sameDetectionParams, withDetectionParam } from './detection-params';
import { BASE, LIMITS, rerunParamCases, staleAtRerunCases, withParamCases } from './fixtures/detection-rerun.cases';
import { staleAtRerun } from './mark-change';
import { frozen } from '../../testing/deep-freeze';

describe('withDetectionParam', () => {
  for (const c of withParamCases) {
    it(`DET-030 DET-031 ${c.id}: ${c.name}`, () => {
      expect(withDetectionParam(frozen({ ...BASE }), c.key, c.value, LIMITS)).toEqual({ ...BASE, ...c.expected });
    });
  }
});

describe('sameDetectionParams', () => {
  it('DET-030 sets are the same only with all five values equal', () => {
    expect(sameDetectionParams(BASE, { ...BASE })).toBe(true);
    for (const key of Object.keys(BASE) as (keyof typeof BASE)[]) {
      expect(sameDetectionParams(BASE, { ...BASE, [key]: BASE[key] + 1 }), key).toBe(false);
    }
  });
});

describe('rerunParams', () => {
  for (const c of rerunParamCases) {
    it(`DET-025 ${c.id}: ${c.name}`, () => {
      expect(rerunParams(c.edit, BASE, c.pageSet, c.scope)).toEqual(c.expected);
    });
  }
});

describe('staleAtRerun', () => {
  for (const c of staleAtRerunCases) {
    it(`ANN-015 DET-026 ${c.id}: ${c.name}`, () => {
      const stale = staleAtRerun(c.steps, new Set(c.changed));
      expect(c.steps.filter((s) => stale.has(s)).map((s) => s.name)).toEqual(c.stale);
    });
  }
});
