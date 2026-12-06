// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { nextStep, rerunParams, sameDetectionParams, withDetectionParam } from './detection-params';
import { BASE, LIMITS, rerunParamCases, staleAtRerunCases, withParamCases } from './fixtures/detection-rerun.cases';
import { staleAtRerun } from './mark-change';
import { frozen } from '../../testing/deep-freeze';

describe('nextStep', () => {
  it('DET-030 goes to the next multiple of the step, also from a value between two, and stays in the range', () => {
    expect([nextStep(150, 1, LIMITS.dpi), nextStep(150, -1, LIMITS.dpi)]).toEqual([160, 140]);
    expect([nextStep(154, 1, LIMITS.dpi), nextStep(154, -1, LIMITS.dpi)]).toEqual([160, 150]);
    expect([nextStep(300, 1, LIMITS.dpi), nextStep(55, -1, LIMITS.dpi)]).toEqual([300, 50]);
    expect([nextStep(0.52, 1, LIMITS.width), nextStep(0.55, -1, LIMITS.width)]).toEqual([0.55, 0.5]);
  });
});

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
    it(`DET-039 ${c.id}: ${c.name}`, () => {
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
