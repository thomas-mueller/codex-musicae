import { describe, expect, it } from 'vitest';

import {
  END_RATIO, ONE_JUMP, UPDATE_COUNTS, endZoneCases, toolEndCases, toolTapCases, updateJumpCases,
} from './fixtures/mark-tools.cases';
import { endZones, toolEnds, toolTap } from './mark-tools';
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
