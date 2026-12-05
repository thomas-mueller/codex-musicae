// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  END_RATIO, FADE, ONE_JUMP, UPDATE_COUNTS, distanceCases, endZoneCases, opacityCases, toolEndCases, toolTapCases, updateJumpCases,
} from './fixtures/mark-tools.cases';
import { candidateDistance, candidateOpacity, chosenEnd, endZones, otherFileTap, toolEnds, toolTap } from './mark-tools';
import { EMPTY_SYSTEM_MARKS, findMark, setMarkText, updateJump } from './marks';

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

describe('setMarkText', () => {
  const at = { pageIndex: 0, system: 1 };
  const all = {
    ...ONE_JUMP,
    start: { at },
    bookmarks: [{ id: 1, at }],
    stops: [{ at }],
    breaks: [{ at }],
  };
  const keys = [{ kind: 'jump', id: 1 }, { kind: 'bookmark', id: 1 }, { kind: 'start' }, { kind: 'stop', at }, { kind: 'break', at }] as const;
  for (const key of keys) {
    it(`MRK-032 MRK-011 sets, replaces and removes the user text of a ${key.kind}, and of no other mark`, () => {
      const named = setMarkText(all, key, 'Segno')!;
      expect(findMark(named, key)?.text).toBe('Segno');
      for (const other of keys.filter((k) => k !== key)) {
        expect(findMark(named, other), other.kind).toBe(findMark(all, other));
      }
      expect(findMark(setMarkText(named, key, 'Coda')!, key)?.text).toBe('Coda');
      expect(findMark(setMarkText(named, key, '')!, key)).toStrictEqual(findMark(all, key));
    });
  }

  it('MRK-032 a mark that is not there takes no text', () => {
    expect(setMarkText(ONE_JUMP, { kind: 'start' }, 'x')).toBeNull();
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

describe('otherFileTap', () => {
  const at = { pageIndex: 0, system: 3 };
  const there = { pageIndex: 0, system: 1 };
  const chosen = { file: 'A.pdf', marks: ONE_JUMP };
  const tapped = { file: 'B.pdf', marks: EMPTY_SYSTEM_MARKS };

  it('MRK-037 MRK-038 start first: the jump is stored in the file of the chosen start and names the tapped file', () => {
    expect(otherFileTap({ from: { pageIndex: 0, system: 2 } }, there, chosen, tapped)).toEqual({
      holder: 'chosen',
      result: { kind: 'add', mark: { kind: 'jump', from: { pageIndex: 0, system: 2 }, to: { ...there, file: 'B.pdf' }, pass: 2 } },
    });
  });

  it('MRK-037 MRK-038 target first: the jump is stored in the tapped file of the start and names the chosen one', () => {
    expect(otherFileTap({ to: there }, at, chosen, tapped)).toEqual({
      holder: 'tapped',
      result: { kind: 'add', mark: { kind: 'jump', from: at, to: { ...there, file: 'A.pdf' }, pass: 1 } },
    });
  });

  it('MRK-045 a new target for a jump may lie in another file', () => {
    expect(otherFileTap({ from: at, editJumpId: 1 }, there, chosen, tapped)).toEqual({
      holder: 'chosen',
      result: { kind: 'retarget', id: 1, to: { ...there, file: 'B.pdf' } },
    });
  });
});
