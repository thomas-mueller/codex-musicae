/**
 * core/mark-markers — the chips of the marks on the systems: where each sits, what it says and which color it takes.
 * Requirements: MRK-031, MRK-033, MRK-035, MRK-044, MRK-051, MRK-052.
 */
import { jumpColorIndex } from './edits';
import type { Rect } from './geometry';
import { formatLabel } from './labels';
import type { LabelFormat, LabelInput, OtherPlace } from './labels';
import type { MarkPositions } from './mark-positions';
import type { SystemEnd } from './mark-tools';
import { isCrossFile, printIndex } from './marks';
import type { FileRef, MarkKey, PointMark, SystemMarks, SystemRef } from './marks';
import type { SystemInfo } from './model';

type MarkerKind = 'jump' | 'bookmark' | 'start' | 'stop' | 'break';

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
  /** The mark the chip shows: what a tap selects. */
  readonly mark: MarkKey;
  /** Jumps only: the junction at the other end, for the long press; null for a target in another file. */
  readonly otherJunction: number | null;
  /** Index into the palette of its kind (jumps, bookmarks); 0 otherwise. */
  readonly colorIndex: number;
  readonly label: string;
}

export interface MarkerInput {
  readonly marks: SystemMarks;
  /** The systems of the usable pages in print order. */
  readonly systems: readonly SystemInfo[];
  readonly pageSystemCounts: readonly number[];
  readonly positions: MarkPositions;
  /** The playing-order numbers by system, in print order. */
  readonly numbers: readonly (readonly number[])[];
  readonly format: LabelFormat;
  readonly bookmarkColors: number;
  readonly jumpColors: number;
  /** The playing-order numbers of a system of another file; null while that file is not open. */
  readonly numbersIn: (reference: FileRef) => readonly number[] | null;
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
  const other = (reference: FileRef): OtherPlace => ({ file: reference.file, numbers: input.numbersIn(reference) });
  const out: MarkMarker[] = [];
  const add = (
    at: Placed | null,
    marker: Pick<MarkMarker, 'key' | 'kind' | 'side' | 'mark'> & Partial<Pick<MarkMarker, 'role' | 'otherJunction' | 'colorIndex'>>,
    label: (index: number) => LabelInput,
  ): void => {
    if (at !== null) {
      const { index, pageIndex, box } = at;
      out.push({ role: null, otherJunction: null, colorIndex: 0, ...marker, pageIndex, box, label: formatLabel(label(index), format) });
    }
  };

  if (marks.start !== null) {
    const { at, text } = marks.start;
    add(place(at), { key: 'start', kind: 'start', side: 'left', mark: { kind: 'start' } }, (index) => ({
      kind: 'start',
      numbers: input.numbers[index - 1] ?? [],
      text,
    }));
  }
  for (const { id, at, ref, text } of marks.bookmarks) {
    const colorIndex = (id - 1) % input.bookmarkColors;
    add(place(at), { key: `bookmark:${id}`, kind: 'bookmark', side: 'left', colorIndex, mark: { kind: 'bookmark', id } }, (index) => ({
      kind: 'bookmark',
      numbers: input.numbers[index - 1] ?? [],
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
      previous: around?.previous ?? null,
      next: around?.next ?? null,
      pass,
      target: isCrossFile(to) ? other(to) : undefined,
      text,
    });
    const shared = { kind: 'jump', mark: { kind: 'jump', id }, colorIndex: jumpColorIndex(id, input.jumpColors) } as const;
    // junction k is the right side of system k and the left side of system k + 1
    add(origin, { ...shared, key: `jump:${id}`, side: 'right', role: 'origin', otherJunction: target === null ? null : target.index - 1 }, label);
    add(target, { ...shared, key: `jumpEnd:${id}`, side: 'left', role: 'target', otherJunction: origin?.index ?? null }, label);
  }
  const points = (kind: 'stop' | 'break', list: readonly PointMark[], label: (index: number, text?: string) => LabelInput): void => {
    for (const { at, text } of list) {
      const placed = place(at);
      add(placed, { key: `${kind}:${placed?.index}`, kind, side: 'right', mark: { kind, at } }, (index) => label(index, text));
    }
  };
  points('stop', marks.stops, (index, text) => ({ kind: 'stop', previous: positions.stops.get(index)?.previous ?? null, text }));
  points('break', marks.breaks, (index, text) => {
    const around = positions.breaks.get(index);
    return { kind: 'break', previous: around?.previous ?? null, next: around?.next ?? null, text };
  });
  return out;
}
