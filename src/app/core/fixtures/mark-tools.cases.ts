/**
 * Fixtures: core/mark-tools and `updateJump` of core/marks
 * Requirements: MRK-002, MRK-018..MRK-021, MRK-023..MRK-025
 * Expected values were derived by hand from the requirements.
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { Rect } from '../geometry';
import type { CandidateFading, FadeParams, MarkTool, PendingJump, SystemEnd, TapResult } from '../mark-tools';
import { EMPTY_SYSTEM_MARKS } from '../marks';
import type { SystemMarks, SystemRef } from '../marks';

const s = (pageIndex: number, system: number): SystemRef => ({ pageIndex, system });
const r = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

export const END_RATIO = 0.2;

/** One jump already starts at system 2 of page 0. */
export const ONE_JUMP: SystemMarks = {
  ...EMPTY_SYSTEM_MARKS,
  jumps: [{ id: 1, from: s(0, 2), to: s(0, 1), pass: 1 }],
  nextJumpId: 2,
};

export const endZoneCases: ReadonlyArray<{
  id: string; req: string; name: string; systems: Rect[]; ends: SystemEnd[];
  expected: { system: number; end: SystemEnd; rect: Rect }[];
}> = [
  { id: 'Z01', req: 'MRK-019', name: 'both ends take the ratio of the system width', systems: [r(50, 100, 500, 80)],
    ends: ['left', 'right'], expected: [
      { system: 1, end: 'left', rect: r(50, 100, 100, 80) },
      { system: 1, end: 'right', rect: r(450, 100, 100, 80) },
    ] },
  { id: 'Z02', req: 'MRK-019', name: 'overlapping systems: the smaller one comes last, so it is on top',
    systems: [r(0, 0, 100, 10), r(0, 5, 200, 50)], ends: ['left'], expected: [
      { system: 2, end: 'left', rect: r(0, 5, 40, 50) },
      { system: 1, end: 'left', rect: r(0, 0, 20, 10) },
    ] },
  { id: 'Z03', req: 'MRK-020', name: 'no ends, no zones', systems: [r(50, 100, 500, 80)], ends: [], expected: [] },
];

export const toolEndCases: ReadonlyArray<{
  id: string; req: string; tool: MarkTool | null; pending: PendingJump | null; expected: SystemEnd[];
}> = [
  { id: 'E01', req: 'MRK-020', tool: null, pending: null, expected: [] },
  { id: 'E02', req: 'MRK-020', tool: 'bookmark', pending: null, expected: ['left'] },
  { id: 'E03', req: 'MRK-020', tool: 'start', pending: null, expected: ['left'] },
  { id: 'E04', req: 'MRK-020', tool: 'stop', pending: null, expected: ['right'] },
  { id: 'E05', req: 'MRK-020', tool: 'break', pending: null, expected: ['right'] },
  { id: 'E06', req: 'MRK-021', tool: 'jump', pending: null, expected: ['left', 'right'] },
  { id: 'E07', req: 'MRK-021', tool: 'jump', pending: { from: s(0, 1) }, expected: ['left'] },
  { id: 'E08', req: 'MRK-021', tool: 'jump', pending: { to: s(0, 1) }, expected: ['right'] },
  { id: 'E09', req: 'MRK-021', tool: null, pending: { from: s(0, 1), editJumpId: 1 }, expected: ['left'] },
];

export const toolTapCases: ReadonlyArray<{
  id: string; req: string; name: string; tool: MarkTool | null; pending: PendingJump | null; at: SystemRef; end: SystemEnd;
  expected: TapResult | null;
}> = [
  { id: 'T01', req: 'MRK-018', name: 'bookmark on a left end', tool: 'bookmark', pending: null, at: s(0, 3), end: 'left',
    expected: { kind: 'add', mark: { kind: 'bookmark', at: s(0, 3) } } },
  { id: 'T02', req: 'MRK-018', name: 'start mark on a left end', tool: 'start', pending: null, at: s(1, 1), end: 'left',
    expected: { kind: 'add', mark: { kind: 'start', at: s(1, 1) } } },
  { id: 'T03', req: 'MRK-018', name: 'stop on a right end', tool: 'stop', pending: null, at: s(0, 3), end: 'right',
    expected: { kind: 'add', mark: { kind: 'stop', at: s(0, 3) } } },
  { id: 'T04', req: 'MRK-018', name: 'slide break on a right end', tool: 'break', pending: null, at: s(0, 3), end: 'right',
    expected: { kind: 'add', mark: { kind: 'break', at: s(0, 3) } } },
  { id: 'T05', req: 'MRK-020', name: 'a bookmark on a right end does nothing', tool: 'bookmark', pending: null, at: s(0, 3),
    end: 'right', expected: null },
  { id: 'T06', req: 'MRK-020', name: 'a stop on a left end does nothing', tool: 'stop', pending: null, at: s(0, 3), end: 'left',
    expected: null },
  { id: 'T07', req: 'MRK-021', name: 'a right end sets the jump start', tool: 'jump', pending: null, at: s(0, 2), end: 'right',
    expected: { kind: 'pick', pending: { from: s(0, 2) } } },
  { id: 'T08', req: 'MRK-021', name: 'a left end sets the jump target', tool: 'jump', pending: null, at: s(0, 1), end: 'left',
    expected: { kind: 'pick', pending: { to: s(0, 1) } } },
  { id: 'T09', req: 'MRK-021', name: 'start then target, with the default pass', tool: 'jump', pending: { from: s(0, 2) },
    at: s(0, 1), end: 'left', expected: { kind: 'add', mark: { kind: 'jump', from: s(0, 2), to: s(0, 1), pass: 2 } } },
  { id: 'T10', req: 'MRK-021', name: 'target then start, with the default pass', tool: 'jump', pending: { to: s(0, 1) },
    at: s(0, 2), end: 'right', expected: { kind: 'add', mark: { kind: 'jump', from: s(0, 2), to: s(0, 1), pass: 2 } } },
  { id: 'T11', req: 'MRK-021', name: 'a second start end is not taken', tool: 'jump', pending: { from: s(0, 2) }, at: s(0, 3),
    end: 'right', expected: null },
  { id: 'T12', req: 'MRK-021', name: 'a new target for an existing jump', tool: null, pending: { from: s(0, 2), editJumpId: 1 },
    at: s(1, 1), end: 'left', expected: { kind: 'retarget', id: 1, to: s(1, 1) } },
  { id: 'T13', req: 'MRK-020', name: 'without a tool nothing is taken', tool: null, pending: null, at: s(0, 1), end: 'left',
    expected: null },
];

/** Two pages with 3 and 2 systems. */
export const UPDATE_COUNTS = [3, 2];

export const updateJumpCases: ReadonlyArray<{
  id: string; req: string; name: string; jumpId: number; patch: { to?: SystemRef; pass?: number };
  expected: { to: SystemRef; pass: number } | null;
}> = [
  { id: 'U01', req: 'MRK-023', name: 'a new pass keeps the ends', jumpId: 1, patch: { pass: 3 },
    expected: { to: s(0, 1), pass: 3 } },
  { id: 'U02', req: 'MRK-021', name: 'a new target keeps the pass', jumpId: 1, patch: { to: s(1, 2) },
    expected: { to: s(1, 2), pass: 1 } },
  { id: 'U03', req: 'MRK-002', name: 'the system directly after the start is rejected', jumpId: 1, patch: { to: s(0, 3) },
    expected: null },
  { id: 'U04', req: 'MRK-023', name: 'a pass below 1 is rejected', jumpId: 1, patch: { pass: 0 }, expected: null },
  { id: 'U05', req: 'MRK-023', name: 'an unknown jump is rejected', jumpId: 9, patch: { pass: 2 }, expected: null },
  { id: 'U06', req: 'MRK-021', name: 'a target outside the file layout is rejected', jumpId: 1, patch: { to: s(2, 1) },
    expected: null },
];

/** Linear falls from 1 at distance 1 to the floor at distance 5, so by 0.2 per system. */
export const FADE: FadeParams = { fadeSystems: 5, halfSystems: 2, floor: 0.2 };

export const opacityCases: ReadonlyArray<{ id: string; req: string; fading: CandidateFading; distance: number; expected: number }> = [
  { id: 'O01', req: 'MRK-025', fading: 'linear', distance: 0, expected: 1 },
  { id: 'O02', req: 'MRK-025', fading: 'linear', distance: 1, expected: 1 },
  { id: 'O03', req: 'MRK-025', fading: 'linear', distance: 3, expected: 0.6 },
  { id: 'O04', req: 'MRK-025', fading: 'linear', distance: 5, expected: 0.2 },
  { id: 'O05', req: 'MRK-025', fading: 'linear', distance: 40, expected: 0.2 },
  { id: 'O06', req: 'MRK-025', fading: 'exponential', distance: 0, expected: 1 },
  { id: 'O07', req: 'MRK-025', fading: 'exponential', distance: 1, expected: 1 },
  { id: 'O08', req: 'MRK-025', fading: 'exponential', distance: 3, expected: 0.5 },
  { id: 'O09', req: 'MRK-025', fading: 'exponential', distance: 5, expected: 0.25 },
  { id: 'O10', req: 'MRK-025', fading: 'exponential', distance: 40, expected: 0.2 },
  { id: 'O11', req: 'MRK-025', fading: 'constant', distance: 40, expected: 1 },
];

/** Layout [3, 2]: print indices 1..3 on page 0, 4 and 5 on page 1. */
export const distanceCases: ReadonlyArray<{
  id: string; req: string; name: string; pending: PendingJump; system: SystemRef; expected: number | null;
}> = [
  { id: 'D01', req: 'MRK-024', name: 'the chosen start offers its own left end', pending: { from: s(0, 2) }, system: s(0, 2), expected: 0 },
  { id: 'D02', req: 'MRK-024', name: 'the chosen target offers its own right end', pending: { to: s(0, 2) }, system: s(0, 2), expected: 0 },
  { id: 'D03', req: 'MRK-024', name: 'a target before the start', pending: { from: s(1, 1) }, system: s(0, 1), expected: 3 },
  { id: 'D04', req: 'MRK-024', name: 'a start behind the target', pending: { to: s(0, 1) }, system: s(1, 2), expected: 4 },
  { id: 'D05', req: 'MRK-002', name: 'no target directly after the start, also across pages', pending: { from: s(0, 3) },
    system: s(1, 1), expected: null },
  { id: 'D06', req: 'MRK-002', name: 'no start directly before the target', pending: { to: s(1, 1) }, system: s(0, 3), expected: null },
  { id: 'D07', req: 'MRK-024', name: 'the system before the start is a target', pending: { from: s(0, 3) }, system: s(0, 2), expected: 1 },
  { id: 'D08', req: 'MRK-024', name: 'a new target for an existing jump', pending: { from: s(0, 1), editJumpId: 1 }, system: s(0, 3),
    expected: 2 },
  { id: 'D09', req: 'MRK-024', name: 'a system outside the layout', pending: { from: s(0, 1) }, system: s(2, 1), expected: null },
];
