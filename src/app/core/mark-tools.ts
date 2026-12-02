/**
 * core/mark-tools — the mark tools of organization mode: the active areas at the ends of a system and what a tap does.
 * Requirements: MRK-018..MRK-021.
 */
import type { Rect } from './geometry';
import { rectArea } from './geometry';
import { defaultPass } from './marks';
import type { NewMark, SystemMarks, SystemRef } from './marks';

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
  | { readonly kind: 'retarget'; readonly id: number; readonly to: SystemRef };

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
