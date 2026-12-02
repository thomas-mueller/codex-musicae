import { printIndex } from '../../core';
import type { SystemInfo, SystemMarks, SystemRef } from '../../core';

/** MRK-053: the lines one gap bar shows. */
export interface BarLines {
  readonly start: boolean;
  readonly stop: boolean;
  readonly break: boolean;
}

/** Identifies a bar: a junction on a page change has one on each page. */
export const barKey = (junction: number, pageIndex: number): string => `${junction}:${pageIndex}`;

/**
 * MRK-053: the lines by bar. The gap before the start system gets the start line, the gap after a system with a stop or a
 * slide break theirs; always the bar next to the system, on its own page.
 */
export function barLines(
  marks: SystemMarks,
  systems: readonly SystemInfo[],
  pageSystemCounts: readonly number[],
): Map<string, BarLines> {
  const lines = new Map<string, BarLines>();
  const add = (at: SystemRef, kind: keyof BarLines, before: boolean): void => {
    const index = printIndex(at, pageSystemCounts);
    const system = index === null ? undefined : systems[index - 1];
    if (index !== null && system !== undefined) {
      // junction k is the gap after system k
      const key = barKey(before ? index - 1 : index, system.pageIndex);
      lines.set(key, { ...(lines.get(key) ?? { start: false, stop: false, break: false }), [kind]: true });
    }
  };
  if (marks.start !== null) {
    add(marks.start.at, 'start', true);
  }
  marks.stops.forEach(({ at }) => add(at, 'stop', false));
  marks.breaks.forEach(({ at }) => add(at, 'break', false));
  return lines;
}
