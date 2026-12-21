/**
 * Fixtures: the replay input of core/mark-positions and the jump colors of core/mark-markers
 * Requirements: ORG-018, PLY-016, PLY-017, MRK-001
 * V2-M10 S4 moved these cases from core/edits, which held the junction view (docs/changelog.md).
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import { EMPTY_SYSTEM_MARKS } from '../marks';
import type { SystemMarks } from '../marks';
import type { PositionInput } from '../mark-positions';

export const jumpColorCases: ReadonlyArray<{ id: string; req: string; jumpId: number; paletteSize: number; expected: number }> = [
  { id: 'CL1', req: 'MRK-052', jumpId: 1, paletteSize: 8, expected: 0 },
  { id: 'CL2', req: 'MRK-052', jumpId: 2, paletteSize: 8, expected: 1 },
  { id: 'CL3', req: 'MRK-052', jumpId: 8, paletteSize: 8, expected: 7 },
  { id: 'CL4', req: 'MRK-052', jumpId: 9, paletteSize: 8, expected: 0 },
  { id: 'CL5', req: 'MRK-052', jumpId: 17, paletteSize: 8, expected: 0 },
  { id: 'CL6', req: 'MRK-052', jumpId: 5, paletteSize: 3, expected: 1 },
];

const p = (system: number) => ({ pageIndex: 0, system });
const last = (system: number) => ({ pageIndex: 2, system });
const FOREIGN = { file: 'Coda.pdf', pageIndex: 0, system: 1 };

/** Layout [3, 0, 2]: junctions 1..3 on page 0, systems 4 and 5 on page 2. */
export const VIEW_COUNTS = [3, 0, 2];

/** Marks of which the replay takes jumps 1 and 2 (the second leaves the file), the stops on p0s3 and on the last system (junction 5) and the break on p2s1. */
export const MIXED_MARKS: SystemMarks = {
  ...EMPTY_SYSTEM_MARKS,
  start: { at: p(2), text: 'Intro' },
  bookmarks: [{ id: 1, at: p(3), ref: FOREIGN }],
  jumps: [
    { id: 1, from: last(2), to: p(1), pass: 1, text: 'D.C.' },
    { id: 2, from: p(3), to: FOREIGN, pass: 1 },
    { id: 3, from: p(1), to: p(2), pass: 1 },
    { id: 4, from: { pageIndex: 1, system: 1 }, to: p(1), pass: 1 },
  ],
  stops: [{ at: p(3) }, { at: last(2) }],
  breaks: [{ at: last(1) }, { at: { pageIndex: 4, system: 1 } }],
  nextJumpId: 5,
  nextBookmarkId: 2,
};

export const MIXED_INPUT: PositionInput = {
  jumps: [{ id: 1, origin: 5, target: 0, pass: 1 }, { id: 2, origin: 3, target: 3, pass: 1, exit: true }], stops: [3, 5], breaks: [4],
};

