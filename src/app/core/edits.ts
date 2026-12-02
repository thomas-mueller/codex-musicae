/**
 * core/edits — the temporary junction view of the marks (V2-M4), still read by the markers, bar rows and the marks list
 * until V2-M10 S3 and S4 rebuild them on systems.
 * Requirements: ORG-018, ORG-021, PLY-016, MRK-001.
 *
 * Junction k is the right side of system k (a jump start, stop or slide break) and the left side of system k+1 (a jump
 * target). `counts[pageIndex]` is the number of systems per page. `DocMarks` is the junction VIEW of the stored
 * `SystemMarks`; it is never stored, and marks it does not show (start mark, bookmarks, cross-file jumps) are not in it.
 */
import type { SystemMarks } from './marks';
import type { Jump } from './model';
import { derivePlayingOrderInput, junctionJumps } from './playing-order';

interface MarkedJump extends Jump {
  /** Stable id (1, 2, 3, ...) that never changes and is never reused within a document. */
  readonly id: number;
}

export interface DocMarks {
  /** In creation order (PLY-006: the earlier one wins on equal origin and pass). */
  readonly jumps: readonly MarkedJump[];
  /** Junctions 1..N-1, ascending, unique. */
  readonly breaks: readonly number[];
  /** Junctions 1..N-1, ascending, unique. */
  readonly stops: readonly number[];
  /** Id given to the next created jump. */
  readonly nextJumpId: number;
}

export const EMPTY_MARKS: DocMarks = { jumps: [], breaks: [], stops: [], nextJumpId: 1 };

/** The marks as junctions: jumps in creation order, breaks and stops as ascending junctions. */
export function junctionView(marks: SystemMarks, counts: readonly number[]): DocMarks {
  const { breaks, stops } = derivePlayingOrderInput(marks, counts, 0);
  return { jumps: junctionJumps(marks, counts), breaks, stops, nextJumpId: marks.nextJumpId };
}

/** ORG-018: palette index of a jump = (jump.id - 1) mod paletteSize. */
export function jumpColorIndex(jumpId: number, paletteSize: number): number {
  return (((jumpId - 1) % paletteSize) + paletteSize) % paletteSize;
}
