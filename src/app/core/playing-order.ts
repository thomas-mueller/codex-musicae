/**
 * core/playing-order — playing-order replay, stops, numbering, forced slide breaks.
 * Requirements: PLY-002..PLY-017.
 */
import { isCrossFile, printIndex } from './marks';
import type { FileRef, SystemMarks, SystemRef } from './marks';
import type { Jump } from './model';

/** PLY-017: where the order of this file ends because a cross-file jump fired: that jump and its target. */
interface CrossExit {
  readonly jumpId: number;
  readonly to: FileRef;
}

/** A jump of the replay; with `exit` it leaves the file (its `target` then has no meaning and equals its origin). */
type OrderJump = Jump & { readonly exit?: CrossExit };

export interface PlayingOrderInput {
  /** N, the number of systems. Junctions are 0..N. */
  readonly systemCount: number;
  /** In creation order: when several jumps share origin and pass, the FIRST in this array wins. */
  readonly jumps: readonly OrderJump[];
  /** Junctions 1..N-1. Order does not matter. */
  readonly stops: readonly number[];
  /** Safety cap on the number of entries (PLY-005). */
  readonly maxLength: number;
  /** PLY-015: the junction 0..N at which the replay starts (this start is the first arrival there); absent = 0. */
  readonly startJunction?: number;
}

export interface PlayingOrder {
  /** System indices (1..N) in playing order. */
  readonly entries: readonly number[];
  /**
   * between[i] = junctions at which the playing position arrived after playing entries[i] and before playing
   * entries[i+1], in visit order. The first element is always entries[i] (the junction after that system).
   * Length = max(0, entries.length - 1).
   */
  readonly between: readonly (readonly number[])[];
  /** True when the cap stopped generation. */
  readonly truncatedByCap: boolean;
  /** PLY-017: present when a cross-file jump ended the order. */
  readonly exit?: CrossExit;
}

/**
 * Replay (PLY-002, PLY-015):
 *   position = startJunction (0 when absent); arrivals[0..N] = 0; entries = []
 *   loop:
 *     arrivals[position] += 1; record the arrival event (junction = position, entriesSoFar = entries.length)
 *     if a jump has origin == position and pass == arrivals[position] (first in array order wins):
 *         if it leaves the file (PLY-017): exit = jump.exit; stop
 *         position = jump.target; continue
 *     if position == N: stop
 *     if entries.length >= maxLength: truncatedByCap = true; stop
 *     append system position + 1 to entries; position += 1
 * Stops (PLY-008), applied after the replay: for every stop junction that has at least one arrival event,
 * cutLength = entriesSoFar of its LAST arrival event. If any stop was reached, keep only the first
 * min(cutLength over reached stops) entries and the first (that - 1) elements of `between` (never negative).
 * A stop that was never reached has no effect. A reached stop also discards the exit: the order ends before it.
 * `systemCount` 0 gives an empty order.
 */
export function generatePlayingOrder(input: PlayingOrderInput): PlayingOrder {
  const n = input.systemCount;

  // Jumps grouped by origin, array order preserved so the first match wins (PLY-006).
  const jumpsByOrigin = new Map<number, OrderJump[]>();
  for (const jump of input.jumps) {
    const list = jumpsByOrigin.get(jump.origin);
    if (list) {
      list.push(jump);
    } else {
      jumpsByOrigin.set(jump.origin, [jump]);
    }
  }

  const arrivals = new Map<number, number>();
  let entries: number[] = [];
  const events: { readonly junction: number; readonly len: number }[] = [];
  let position = input.startJunction ?? 0;
  let truncatedByCap = false;
  let exit: CrossExit | undefined;

  for (;;) {
    const arrival = (arrivals.get(position) ?? 0) + 1;
    arrivals.set(position, arrival);
    events.push({ junction: position, len: entries.length });
    const jump = jumpsByOrigin.get(position)?.find((j) => j.pass === arrival);
    if (jump?.exit) {
      exit = jump.exit;
      break;
    }
    if (jump) {
      position = jump.target;
      continue;
    }
    if (position === n) {
      break;
    }
    if (entries.length >= input.maxLength) {
      truncatedByCap = true;
      break;
    }
    entries.push(position + 1);
    position += 1;
  }

  let between: number[][] = Array.from({ length: Math.max(0, entries.length - 1) }, () => []);
  for (const { junction, len } of events) {
    if (len >= 1 && len <= between.length) {
      between[len - 1]?.push(junction);
    }
  }

  // Stops (PLY-008): cut after the last arrival at each reached stop; the shortest cut wins.
  const lastLengthAt = new Map<number, number>();
  for (const { junction, len } of events) {
    lastLengthAt.set(junction, len);
  }
  let cut = Number.POSITIVE_INFINITY;
  for (const stop of input.stops) {
    const len = lastLengthAt.get(stop);
    if (len !== undefined && len < cut) {
      cut = len;
    }
  }
  if (cut !== Number.POSITIVE_INFINITY) {
    entries = entries.slice(0, cut);
    between = between.slice(0, Math.max(0, cut - 1));
    exit = undefined; // PLY-008: the order ends at the stop, before anything that would follow
  }

  return { entries, between, truncatedByCap, ...(exit === undefined ? {} : { exit }) };
}

/**
 * Numbers per system (PLY-010): result[i] lists, ascending, the 1-based positions in `entries` at which
 * system i + 1 occurs. Length = systemCount; a system never played has an empty list.
 */
export function systemNumbers(order: PlayingOrder, systemCount: number): number[][] {
  const result: number[][] = Array.from({ length: systemCount }, () => []);
  order.entries.forEach((system, i) => {
    result[system - 1]?.push(i + 1);
  });
  return result;
}

/**
 * Forced slide breaks (PLY-011): result[i] is true if any junction in order.between[i] is in `breaks`.
 * Length = order.between.length.
 */
export function forcedBreaks(order: PlayingOrder, breaks: ReadonlySet<number>): boolean[] {
  return order.between.map((junctions) => junctions.some((j) => breaks.has(j)));
}

/** PLY-007: origin and target integers in 0..systemCount, origin !== target, pass an integer >= 1. */
export function isValidJump(jump: Jump, systemCount: number): boolean {
  const { origin, target, pass } = jump;
  return (
    Number.isInteger(origin) && Number.isInteger(target) && Number.isInteger(pass) &&
    origin >= 0 && origin <= systemCount &&
    target >= 0 && target <= systemCount &&
    origin !== target &&
    pass >= 1
  );
}

/** PLY-009, PLY-013: breaks and stops are valid at integer junctions 1..systemCount-1 only. */
export function isValidMarkJunction(junction: number, systemCount: number): boolean {
  return Number.isInteger(junction) && junction >= 1 && junction <= systemCount - 1;
}

export interface DerivedOrderInput extends PlayingOrderInput {
  readonly startJunction: number;
  /** Junctions of the slide breaks, for `forcedBreaks`. */
  readonly breaks: readonly number[];
}

/**
 * The jumps that take part in the replay, as junctions, in creation order and with their ids: a jump with a missing system, a
 * cross-file target or the same junction at both ends is left out.
 */
export function junctionJumps(marks: SystemMarks, pageSystemCounts: readonly number[]): (Jump & { readonly id: number })[] {
  return marks.jumps.flatMap(({ id, from, to, pass }) => {
    const origin = printIndex(from, pageSystemCounts);
    const after = isCrossFile(to) ? null : printIndex(to, pageSystemCounts);
    return origin === null || after === null || origin === after - 1 ? [] : [{ id, origin, target: after - 1, pass }];
  });
}

/**
 * PLY-014..PLY-016: the junction input of the replay, derived from marks on system sides. The right side of system k (global
 * print index, 1..N, N = sum of pageSystemCounts) is junction k, the left side of system k is junction k-1.
 *  - systemCount = N, maxLength as given.
 *  - startJunction = k-1 for the system k of the start mark, 0 without one. Only the start moves: later jumps may go to any
 *    junction, also before it. Stops, breaks and jumps on the right side of system k-1 are at the start junction and act
 *    like those of every other arrival.
 *  - jumps, in array order, as { origin: k(from), target: k(to) - 1, pass }.
 *  - breaks: junction k of each mark, ascending, only 1..N-1 (a break left on the last system has no effect, MRK-005).
 *  - stops: the same, and N too: a stop on the last system ends the order there, at its last arrival (PLY-008).
 * A jump with a cross-file target takes part as an exit (PLY-017).
 * Ignored: every mark whose system does not exist in the layout (a start mark then counts as absent) and jumps whose origin
 * equals their target (possible after a system between them was deleted).
 */
export function derivePlayingOrderInput(marks: SystemMarks, pageSystemCounts: readonly number[], maxLength: number): DerivedOrderInput {
  const systemCount = pageSystemCounts.reduce((sum, n) => sum + n, 0);
  const index = (ref: SystemRef): number | null => printIndex(ref, pageSystemCounts);
  // creation order (PLY-006): local jumps and exits compete for the same arrival
  const jumps = marks.jumps.flatMap(({ id, from, to, pass }): OrderJump[] => {
    if (isCrossFile(to)) {
      const origin = index(from);
      return origin === null ? [] : [{ origin, target: origin, pass, exit: { jumpId: id, to } }];
    }
    return junctionJumps({ ...marks, jumps: [{ id, from, to, pass }] }, pageSystemCounts).map(({ origin, target }) => ({ origin, target, pass }));
  });
  const junctions = (list: readonly { readonly at: SystemRef }[], last: boolean): number[] =>
    list
      .flatMap((mark) => {
        const junction = index(mark.at);
        return junction === null || !(isValidMarkJunction(junction, systemCount) || (last && junction === systemCount)) ? [] : [junction];
      })
      .sort((a, b) => a - b);
  const start = marks.start === null ? null : index(marks.start.at);
  return {
    systemCount,
    startJunction: start === null ? 0 : start - 1,
    jumps,
    stops: junctions(marks.stops, true),
    breaks: junctions(marks.breaks, false),
    maxLength,
  };
}

/**
 * MRK-055: a file holds one stop. Of several stops of older data only the one that ends the playing order stays, and if
 * none is reached the first in print order. The playing order is the same afterwards.
 */
export function keepEffectiveStop(marks: SystemMarks, pageSystemCounts: readonly number[], maxLength: number): SystemMarks {
  if (marks.stops.length <= 1) {
    return marks;
  }
  const input = derivePlayingOrderInput(marks, pageSystemCounts, maxLength);
  const length = (stops: readonly number[]): number => generatePlayingOrder({ ...input, stops }).entries.length;
  const ends = length(input.stops);
  const effective =
    marks.stops.find((stop) => {
      const junction = printIndex(stop.at, pageSystemCounts);
      return junction !== null && ends < length([]) && length([junction]) === ends;
    }) ?? marks.stops[0]!;
  return { ...marks, stops: [effective] };
}
