import { describe, expect, it } from 'vitest';

import {
  END_RATIO, FADE, ONE_JUMP, UPDATE_COUNTS, distanceCases, endZoneCases, opacityCases, toolEndCases, toolTapCases, updateJumpCases,
} from './fixtures/mark-tools.cases';
import { candidateDistance, candidateOpacity, chosenEnd, endZones, toolEnds, toolTap } from './mark-tools';
import { updateJump } from './marks';

describe('endZones', () => {
  for (const c of endZoneCases) {
    it(`${c.req} ${c.id} ${c.name}`, () => {
      expect(endZones(c.systems, END_RATIO, c.ends)).toEqual(c.expected);
    });
  }
});

describe('toolEnds', () => {
  for (const c of toolEndCases) {
    it(`${c.req} ${c.id} ${c.tool ?? 'no tool'}`, () => {
      expect(toolEnds(c.tool, c.pending)).toEqual(c.expected);
    });
  }
});

describe('toolTap', () => {
  for (const c of toolTapCases) {
    it(`${c.req} ${c.id} ${c.name}`, () => {
      expect(toolTap(c.tool, c.pending, c.at, c.end, ONE_JUMP)).toEqual(c.expected);
    });
  }
});

describe('updateJump text', () => {
  it('MRK-011 sets and replaces the user text, keeps it on other changes and removes it when empty', () => {
    const named = updateJump(ONE_JUMP, 1, { text: 'Segno' }, UPDATE_COUNTS)!;
    expect(named.jumps[0]?.text).toBe('Segno');
    expect(updateJump(named, 1, { pass: 2 }, UPDATE_COUNTS)?.jumps[0]?.text).toBe('Segno');
    expect(updateJump(named, 1, { text: '' }, UPDATE_COUNTS)?.jumps[0]).toStrictEqual(ONE_JUMP.jumps[0]);
  });
});

describe('updateJump', () => {
  for (const c of updateJumpCases) {
    it(`${c.req} ${c.id} ${c.name}`, () => {
      const next = updateJump(ONE_JUMP, c.jumpId, c.patch, UPDATE_COUNTS);
      expect(next === null ? null : next.jumps).toEqual(
        c.expected === null ? null : [{ id: 1, from: { pageIndex: 0, system: 2 }, ...c.expected }],
      );
    });
  }
});

describe('chosenEnd', () => {
  it('MRK-024 the start is chosen at its right end, the target at its left end', () => {
    const at = { pageIndex: 0, system: 2 };
    expect(chosenEnd({ from: at })).toEqual({ at, end: 'right' });
    expect(chosenEnd({ to: at })).toEqual({ at, end: 'left' });
  });
});

describe('candidateDistance', () => {
  for (const c of distanceCases) {
    it(`${c.req} ${c.id} ${c.name}`, () => {
      expect(candidateDistance(c.pending, c.system, UPDATE_COUNTS)).toBe(c.expected);
    });
  }
});

describe('candidateOpacity', () => {
  for (const c of opacityCases) {
    it(`${c.req} ${c.id} ${c.fading} at ${c.distance}`, () => {
      expect(candidateOpacity(c.fading, c.distance, FADE)).toBeCloseTo(c.expected, 9);
    });
  }
});
