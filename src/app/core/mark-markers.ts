/**
 * core/mark-markers — the chips of the marks on the systems: where each sits, what it says and which color it takes.
 * Requirements: MRK-027, MRK-031, MRK-033, MRK-035, MRK-044, MRK-051, MRK-052.
 */
import type { Rect } from './geometry';
import { formatLabel } from './labels';
import type { LabelFormat, LabelInput, OtherPlace } from './labels';
import type { MarkPositions } from './mark-positions';
import type { SystemEnd } from './mark-tools';
import { isCrossFile, printIndex } from './marks';
import type { FileRef, JumpMark, MarkKey, PointMark, SystemMarks, SystemRef } from './marks';
import type { SystemInfo } from './model';

export type MarkerKind = 'jump' | 'bookmark' | 'start' | 'stop' | 'break';

export interface MarkMarker {
  /** Unique among the markers of a document. */
  readonly key: string;
  readonly kind: MarkerKind;
  /** For a jump: the end this marker shows. */
  readonly role: 'origin' | 'target' | null;
  /** MRK-001: start mark, jump target and bookmark on the left; jump start, stop and slide break on the right. */
  readonly side: SystemEnd;
  readonly pageIndex: number;
  /** The box of its system in page points. */
  readonly box: Rect;
  /** The mark the chip shows, which a tap selects; null for a jump that another file holds. */
  readonly mark: MarkKey | null;
  /** Jumps only: the junction at the other end in this file, for the long press. */
  readonly otherJunction: number | null;
  /** MRK-050: the other end in another file: its name, the system there and the side of it the jump touches. */
  readonly otherFile: { readonly file: string; readonly at: SystemRef; readonly side: SystemEnd } | null;
  /** Index into the palette of its kind (jumps, bookmarks); 0 otherwise. */
  readonly colorIndex: number;
  readonly label: string;
}

/** A jump of another open file that arrives in this one. */
export interface IncomingJump {
  /** The name of the file that holds the jump. */
  readonly file: string;
  readonly jump: JumpMark;
  /** The page there of the system played before the jump; null if never reached. */
  readonly previousPage: number | null;
}

export interface MarkerInput {
  readonly marks: SystemMarks;
  /** MRK-037: their targets are systems of this file. */
  readonly incoming: readonly IncomingJump[];
  /** The systems of the usable pages in print order. */
  readonly systems: readonly SystemInfo[];
  readonly pageSystemCounts: readonly number[];
  readonly positions: MarkPositions;
  /** The playing-order numbers by system, in print order. */
  readonly numbers: readonly (readonly number[])[];
  readonly format: LabelFormat;
  readonly bookmarkColors: number;
  readonly jumpColors: number;
}

/** MRK-051: the page (1-based) of the system at each playing-order number, as the numbers of the systems tell. */
export function pagesOfNumbers(numbers: readonly (readonly number[])[], systems: readonly SystemInfo[]): Map<number, number> {
  const pages = new Map<number, number>();
  numbers.forEach((list, i) => {
    const system = systems[i];
    if (system !== undefined) {
      list.forEach((number) => pages.set(number, system.pageIndex + 1));
    }
  });
  return pages;
}

/** ORG-018: palette index of a jump = (jump.id - 1) mod paletteSize. */
export function jumpColorIndex(jumpId: number, paletteSize: number): number {
  return (((jumpId - 1) % paletteSize) + paletteSize) % paletteSize;
}

type Placed = Pick<MarkMarker, 'pageIndex' | 'box'> & { readonly index: number };

/**
 * One marker per mark, two per jump. A mark on a system that is not there (yet) gets none. Order: start, bookmarks, jumps in
 * creation order, stops, breaks, so that marks sharing a side of a system stand in this order.
 */
export function markMarkers(input: MarkerInput): MarkMarker[] {
  const { marks, systems, pageSystemCounts, positions, format } = input;
  const place = (ref: SystemRef): Placed | null => {
    const index = printIndex(ref, pageSystemCounts);
    const system = index === null ? undefined : systems[index - 1];
    return index === null || system === undefined ? null : { index, pageIndex: system.pageIndex, box: system.box };
  };
  const pages = pagesOfNumbers(input.numbers, systems);
  const pageOf = (number: number | null | undefined): number | null => (number === null || number === undefined ? null : (pages.get(number) ?? null));
  const other = (reference: FileRef): OtherPlace => ({ file: reference.file, page: reference.pageIndex + 1 });
  const out: MarkMarker[] = [];
  const add = (
    at: Placed | null,
    marker: Pick<MarkMarker, 'key' | 'kind' | 'side' | 'mark'> & Partial<Pick<MarkMarker, 'role' | 'otherJunction' | 'otherFile' | 'colorIndex'>>,
    label: (page: number) => LabelInput,
  ): void => {
    if (at !== null) {
      const { pageIndex, box } = at;
      out.push({ role: null, otherJunction: null, otherFile: null, colorIndex: 0, ...marker, pageIndex, box, label: formatLabel(label(pageIndex + 1), format) });
    }
  };

  if (marks.start !== null) {
    const { at, text } = marks.start;
    add(place(at), { key: 'start', kind: 'start', side: 'left', mark: { kind: 'start' } }, (page) => ({ kind: 'start', page, text }));
  }
  for (const { id, at, ref, text } of marks.bookmarks) {
    const colorIndex = (id - 1) % input.bookmarkColors;
    add(place(at), { key: `bookmark:${id}`, kind: 'bookmark', side: 'left', colorIndex, mark: { kind: 'bookmark', id } }, (page) => ({
      kind: 'bookmark',
      page,
      target: ref === undefined ? undefined : other(ref),
      text,
    }));
  }
  for (const { id, from, to, pass, text } of marks.jumps) {
    const origin = place(from);
    const target = isCrossFile(to) ? null : place(to);
    const around = positions.jumps.get(id);
    const label = (): LabelInput => ({
      kind: 'jump',
      previous: pageOf(around?.previous),
      next: pageOf(around?.next),
      pass,
      target: isCrossFile(to) ? other(to) : undefined,
      text,
    });
    const shared = { kind: 'jump', mark: { kind: 'jump', id }, colorIndex: jumpColorIndex(id, input.jumpColors) } as const;
    // junction k is the right side of system k and the left side of system k + 1
    const otherFile = isCrossFile(to) ? { file: to.file, at: { pageIndex: to.pageIndex, system: to.system }, side: 'left' as const } : null;
    add(origin, { ...shared, key: `jump:${id}`, side: 'right', role: 'origin', otherJunction: target === null ? null : target.index - 1, otherFile }, label);
    add(target, { ...shared, key: `jumpEnd:${id}`, side: 'left', role: 'target', otherJunction: origin?.index ?? null }, label);
  }
  for (const { file, jump, previousPage } of input.incoming) {
    const { id, from, to, pass, text } = jump;
    add(
      place(to),
      {
        key: `incoming:${file}:${id}`,
        kind: 'jump',
        side: 'left',
        role: 'target',
        mark: null,
        otherFile: { file, at: from, side: 'right' },
        colorIndex: jumpColorIndex(id, input.jumpColors),
      },
      (page) => ({ kind: 'incoming', source: { file, page: previousPage }, page, pass, text }),
    );
  }
  const points = (kind: 'stop' | 'break', list: readonly PointMark[], label: (index: number, text?: string) => LabelInput): void => {
    for (const { at, text } of list) {
      const placed = place(at);
      add(placed, { key: `${kind}:${placed?.index}`, kind, side: 'right', mark: { kind, at } }, () => label(placed?.index ?? 0, text));
    }
  };
  points('stop', marks.stops, (index, text) => ({ kind: 'stop', previous: pageOf(positions.stops.get(index)?.previous), text }));
  points('break', marks.breaks, (index, text) => {
    const around = positions.breaks.get(index);
    return { kind: 'break', previous: pageOf(around?.previous), next: pageOf(around?.next), text };
  });
  return out;
}
