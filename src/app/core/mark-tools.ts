/**
 * core/mark-tools — the mark tools of organization mode: the active areas at the ends of a system and what a tap does.
 * Requirements: MRK-018..MRK-021, MRK-024, MRK-025, MRK-037, MRK-038.
 */
import type { Rect } from './geometry';
import { rectArea } from './geometry';
import { defaultPass, printIndex } from './marks';
import type { FileRef, NewMark, SystemMarks, SystemRef } from './marks';

export type SystemEnd = 'left' | 'right';

/** The organization tools that create marks. */
export type MarkTool = 'bookmark' | 'start' | 'stop' | 'jump' | 'break';

/** A jump of which one end is chosen: its start (`from`) or its target (`to`); `editJumpId` gets a new target. */
export type PendingJump =
  | { readonly from: SystemRef; readonly editJumpId?: number }
  | { readonly to: SystemRef };

/** The active area at one end of a system (page points). */
export interface EndZone {
  /** 1-based number among the systems of the page. */
  readonly system: number;
  readonly end: SystemEnd;
  readonly rect: Rect;
}

/** What a tap on an end does: add a mark, choose one end of a jump, or give a jump its new target. */
export type TapResult =
  | { readonly kind: 'add'; readonly mark: NewMark }
  | { readonly kind: 'pick'; readonly pending: PendingJump }
  | { readonly kind: 'retarget'; readonly id: number; readonly to: SystemRef | FileRef };

const TOOL_ENDS: Readonly<Record<MarkTool, readonly SystemEnd[]>> = {
  bookmark: ['left'],
  start: ['left'],
  stop: ['right'],
  break: ['right'],
  jump: ['left', 'right'],
};

/** MRK-020, MRK-021: the ends that take a tap; with a half-defined jump only the end that is still missing. */
export function toolEnds(tool: MarkTool | null, pending: PendingJump | null): readonly SystemEnd[] {
  if (pending !== null) {
    return 'from' in pending ? ['left'] : ['right'];
  }
  return tool === null ? [] : TOOL_ENDS[tool];
}

/**
 * MRK-019: the zones of the given ends on the systems of one page (in reading order), each `ratio` of its system wide.
 * Zones of larger systems come first, so that where boxes overlap the smallest one is on top.
 */
export function endZones(systems: readonly Rect[], ratio: number, ends: readonly SystemEnd[]): EndZone[] {
  return systems
    .map((box, i) => ({ box, system: i + 1 }))
    .sort((a, b) => rectArea(b.box) - rectArea(a.box))
    .flatMap(({ box, system }) => {
      const width = box.width * ratio;
      return ends.map((end) => ({
        system,
        end,
        rect: { x: end === 'left' ? box.x : box.x + box.width - width, y: box.y, width, height: box.height },
      }));
    });
}

/**
 * A tap on one end of a system: null on an end that takes none (MRK-020). A jump is picked in either order (MRK-021) and gets
 * the default pass of its start (MRK-008). Whether the mark is allowed is decided when it is added (`core/marks`).
 */
export function toolTap(
  tool: MarkTool | null,
  pending: PendingJump | null,
  at: SystemRef,
  end: SystemEnd,
  marks: SystemMarks,
): TapResult | null {
  if (!toolEnds(tool, pending).includes(end)) {
    return null;
  }
  const jump = (from: SystemRef, to: SystemRef): TapResult => ({
    kind: 'add',
    mark: { kind: 'jump', from, to, pass: defaultPass(marks, from) },
  });
  if (pending !== null) {
    if (!('from' in pending)) {
      return jump(at, pending.to);
    }
    return pending.editJumpId === undefined ? jump(pending.from, at) : { kind: 'retarget', id: pending.editJumpId, to: at };
  }
  if (tool === 'jump') {
    return { kind: 'pick', pending: end === 'right' ? { from: at } : { to: at } };
  }
  return tool === null ? null : { kind: 'add', mark: { kind: tool, at } };
}

/** MRK-025: how the candidates fade with their distance from the chosen system. */
export const CANDIDATE_FADINGS = ['linear', 'exponential', 'constant'] as const;

export type CandidateFading = (typeof CANDIDATE_FADINGS)[number];

/** What is left of the strength of an exponential candidate after one half-life. */
const HALF = 0.5;

export interface FadeParams {
  readonly fadeSystems: number;
  readonly halfSystems: number;
  readonly floor: number;
}

/** The end of a half-defined jump that is chosen: the system and its side. */
export function chosenEnd(pending: PendingJump): { readonly at: SystemRef; readonly end: SystemEnd } {
  return 'from' in pending ? { at: pending.from, end: 'right' } : { at: pending.to, end: 'left' };
}

/**
 * MRK-024: the distance in print order between the chosen system and `system` if the other end of the jump can be set there,
 * else null. The one pair that is no jump is a target directly after its start (`core/marks`).
 */
export function candidateDistance(pending: PendingJump, system: SystemRef, pageSystemCounts: readonly number[]): number | null {
  const chosen = printIndex(chosenEnd(pending).at, pageSystemCounts);
  const other = printIndex(system, pageSystemCounts);
  if (chosen === null || other === null) {
    return null;
  }
  const [from, to] = 'from' in pending ? [chosen, other] : [other, chosen];
  return to === from + 1 ? null : Math.abs(other - chosen);
}

/**
 * MRK-025: the strength 0..1 of a candidate `distance` systems away. The chosen system and its neighbors are at full
 * strength. Linear falls evenly to the floor at `fadeSystems`; exponential halves every `halfSystems`, never below the
 * floor; constant stays full.
 */
export function candidateOpacity(fading: CandidateFading, distance: number, { fadeSystems, halfSystems, floor }: FadeParams): number {
  const beyond = Math.max(0, distance - 1);
  switch (fading) {
    case 'constant':
      return 1;
    case 'linear':
      return Math.max(floor, 1 - ((1 - floor) * beyond) / (fadeSystems - 1));
    case 'exponential':
      return Math.max(floor, HALF ** (beyond / halfSystems));
  }
}

/** What the tap on the other end does when that end is in another file than the chosen one. */
interface OtherFileTap {
  /** The file the jump is stored in: the one of its start. */
  readonly holder: 'chosen' | 'tapped';
  readonly result: TapResult;
}

/**
 * MRK-037, MRK-038: the missing end of a half-defined jump is tapped in `tapped`, another file than `chosen`, which holds the
 * chosen end. The jump is stored in the file of its start, with the target as a reference by file name.
 */
export function otherFileTap(
  pending: PendingJump,
  at: SystemRef,
  chosen: { readonly file: string; readonly marks: SystemMarks },
  tapped: { readonly file: string; readonly marks: SystemMarks },
): OtherFileTap {
  if ('from' in pending) {
    const to: FileRef = { ...at, file: tapped.file };
    return {
      holder: 'chosen',
      result:
        pending.editJumpId === undefined
          ? { kind: 'add', mark: { kind: 'jump', from: pending.from, to, pass: defaultPass(chosen.marks, pending.from) } }
          : { kind: 'retarget', id: pending.editJumpId, to },
    };
  }
  const to: FileRef = { ...pending.to, file: chosen.file };
  return { holder: 'tapped', result: { kind: 'add', mark: { kind: 'jump', from: at, to, pass: defaultPass(tapped.marks, at) } } };
}
