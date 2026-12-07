/**
 * core/mark-markers — the chips of the marks on the systems: where each sits, what it says and which color it takes.
 * Requirements: MRK-027, MRK-031, MRK-033, MRK-035, MRK-044, MRK-051, MRK-052, SLD-034.
 */
import type { SlideContent } from './composition';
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
  /** The mark the chip shows, which a tap selects; null for a jump that another file holds and a break no mark made. */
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
  /** The playing-order number there of the system played before the jump; null if never reached. */
  readonly previous: number | null;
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
  /** The playing-order numbers of a system of another file; null while that file is not open. */
  readonly numbersIn: (reference: FileRef) => readonly number[] | null;
  /** SLD-034: the slide breaks no mark made: junction → entries played up to there. */
  readonly addedBreaks: ReadonlyMap<number, number>;
}

/** ORG-018: palette index of a jump = (jump.id - 1) mod paletteSize. */
export function jumpColorIndex(jumpId: number, paletteSize: number): number {
  return (((jumpId - 1) % paletteSize) + paletteSize) % paletteSize;
}

type Placed = Pick<MarkMarker, 'pageIndex' | 'box'> & { readonly index: number };

/**
 * One marker per mark, two per jump, and one per added slide break, which looks like that of a break mark. A mark on a system that is not there (yet) gets none. Order: start, bookmarks, jumps in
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
    marker: Pick<MarkMarker, 'key' | 'kind' | 'side' | 'mark'> & Partial<Pick<MarkMarker, 'role' | 'otherJunction' | 'otherFile' | 'colorIndex'>>,
    label: (index: number) => LabelInput,
  ): void => {
    if (at !== null) {
      const { index, pageIndex, box } = at;
      out.push({ role: null, otherJunction: null, otherFile: null, colorIndex: 0, ...marker, pageIndex, box, label: formatLabel(label(index), format) });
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
    const otherFile = isCrossFile(to) ? { file: to.file, at: { pageIndex: to.pageIndex, system: to.system }, side: 'left' as const } : null;
    add(origin, { ...shared, key: `jump:${id}`, side: 'right', role: 'origin', otherJunction: target === null ? null : target.index - 1, otherFile }, label);
    add(target, { ...shared, key: `jumpEnd:${id}`, side: 'left', role: 'target', otherJunction: origin?.index ?? null }, label);
  }
  for (const { file, jump, previous } of input.incoming) {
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
      (index) => ({ kind: 'incoming', source: { file, numbers: previous === null ? [] : [previous] }, numbers: input.numbers[index - 1] ?? [], pass, text }),
    );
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
  for (const [junction, played] of input.addedBreaks) {
    const system = systems[junction - 1];
    add(
      system === undefined ? null : { index: junction, pageIndex: system.pageIndex, box: system.box },
      { key: `addedBreak:${junction}`, kind: 'break', side: 'right', mark: null },
      () => ({ kind: 'break', previous: played, next: played + 1 }),
    );
  }
  return out;
}

/**
 * MRK-027: the markers of the systems that a slide shows, their boxes moved into slide space; a system that only shows
 * dimmed beside the slide's own gets none. A system the slide shows twice gets its markers twice.
 */
export function markersOnSlide(markers: readonly MarkMarker[], contents: readonly SlideContent[]): MarkMarker[] {
  return contents
    .filter((content) => content.kind === 'region')
    .flatMap(({ pageIndex, source, dest, regionIndex }) =>
      markers.flatMap((marker) => {
        const { x, y, width, height } = marker.box;
        const middle = y + height / 2;
        return marker.pageIndex === pageIndex && middle >= source.y && middle < source.y + source.height
          ? [{ ...marker, key: `${regionIndex}:${marker.key}`, box: { x: dest.x + x - source.x, y: dest.y + y - source.y, width, height } }]
          : [];
      }),
    );
}
