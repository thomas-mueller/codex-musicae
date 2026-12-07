// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { jumpColorCases } from './fixtures/position-input.cases';
import { LABEL_FORMAT } from './fixtures/labels.cases';
import { markPositions, positionInput } from './mark-positions';
import { jumpColorIndex, markersOnSlide, markMarkers } from './mark-markers';
import type { MarkerInput } from './mark-markers';
import { EMPTY_SYSTEM_MARKS } from './marks';
import type { SystemMarks, SystemRef } from './marks';
import type { SystemInfo } from './model';

/** Two pages with two systems each. */
const COUNTS = [2, 2];
const SYSTEMS: SystemInfo[] = [1, 2, 3, 4].map((index) => ({
  index,
  pageIndex: index <= 2 ? 0 : 1,
  box: { x: 0, y: index % 2 === 1 ? 100 : 500, width: 500, height: 100 },
}));
const at = (index: number): SystemRef => ({ pageIndex: index <= 2 ? 0 : 1, system: index <= 2 ? index : index - 2 });
const PALETTE = 3;

function markersOf(patch: Partial<SystemMarks>, over: Partial<MarkerInput> = {}) {
  const marks = { ...EMPTY_SYSTEM_MARKS, ...patch };
  const positions = markPositions(positionInput(marks, COUNTS), SYSTEMS.length, 100);
  return markMarkers({
    marks,
    incoming: [],
    systems: SYSTEMS,
    pageSystemCounts: COUNTS,
    positions,
    numbers: SYSTEMS.map((system) => [system.index]),
    format: LABEL_FORMAT,
    jumpColors: PALETTE,
    bookmarkColors: PALETTE,
    numbersIn: () => null,
    addedBreaks: new Map(),
    ...over,
  });
}

describe('markMarkers', () => {
  it('SLD-034 an added slide break has the chip of a break mark at the same place, and no mark behind it', () => {
    const marked = markersOf({ breaks: [{ at: at(2) }] })[0]!;
    const added = markersOf({}, { addedBreaks: new Map([[2, 2]]) });
    expect(added).toEqual([{ ...marked, key: 'addedBreak:2', mark: null }]);
  });

  it('MRK-052 a jump has a marker at each end, on the sides of its systems, with the same label and color', () => {
    // 1 2 3 4 | jump 4 -> 1 | 2 3 4
    const [start, end] = markersOf({ jumps: [{ id: 2, from: at(4), to: at(2), pass: 1 }] });
    expect(start).toMatchObject({ kind: 'jump', role: 'origin', side: 'right', pageIndex: 1, box: SYSTEMS[3]!.box, otherJunction: 1 });
    expect(end).toMatchObject({ kind: 'jump', role: 'target', side: 'left', pageIndex: 0, box: SYSTEMS[1]!.box, otherJunction: 4 });
    expect([start!.label, end!.label]).toEqual(['4 → 5 ×1', '4 → 5 ×1']);
    expect([start!.colorIndex, end!.colorIndex]).toEqual([1, 1]);
  });

  it('MRK-051 every kind of mark has its marker on its side, in the order start, bookmark, jump, stop, break', () => {
    const markers = markersOf({
      start: { at: at(1), text: 'Intro' },
      bookmarks: [{ id: 1, at: at(1) }],
      stops: [{ at: at(3) }],
      breaks: [{ at: at(2), text: 'turn' }],
    });
    expect(markers.map((m) => [m.kind, m.side, m.pageIndex, m.label])).toEqual([
      ['start', 'left', 0, '1 Intro'],
      ['bookmark', 'left', 0, '1'],
      ['stop', 'right', 1, '3'],
      ['break', 'right', 0, '2 | 3 turn'],
    ]);
  });

  it('MRK-033 bookmarks take the colors of their palette cyclically by id', () => {
    const bookmarks = Array.from({ length: PALETTE + 1 }, (_, i) => ({ id: i + 1, at: at(1) }));
    expect(markersOf({ bookmarks }).map((m) => m.colorIndex)).toEqual([0, 1, 2, 0]);
  });

  it('MRK-012 a place in another file is named, with its numbers while that file is open', () => {
    const far = { file: 'Coda.pdf', pageIndex: 0, system: 1 };
    const marks = { bookmarks: [{ id: 1, at: at(1), ref: far }], jumps: [{ id: 1, from: at(2), to: far, pass: 1 }] };
    expect(markersOf(marks).map((m) => m.label)).toEqual(['1 Coda.pdf', '2 → Coda.pdf ×1']);
    expect(markersOf(marks, { numbersIn: () => [2, 7] }).map((m) => m.label)).toEqual(['1 Coda.pdf 2, 7', '2 → Coda.pdf 2, 7 ×1']);
    expect(markersOf(marks).filter((m) => m.kind === 'jump')).toHaveLength(1); // no end in this file
  });

  it('MRK-031 a mark on a system that is not there yet has no marker', () => {
    expect(markersOf({ stops: [{ at: { pageIndex: 5, system: 1 } }] })).toEqual([]);
  });
});

describe('jumpColorIndex', () => {
  for (const c of jumpColorCases) {
    it(`${c.req} ${c.id}: id ${c.jumpId} of ${c.paletteSize}`, () => {
      expect(jumpColorIndex(c.jumpId, c.paletteSize)).toBe(c.expected);
    });
  }
});

describe('incoming jumps', () => {
  it('MRK-037 MRK-050 a jump of another file has a chip on the left of its target here, which is no mark of this file', () => {
    const jump = { id: 2, from: { pageIndex: 0, system: 1 }, to: { file: 'Here.pdf', pageIndex: 1, system: 1 }, pass: 1 };
    const [chip] = markersOf({}, { incoming: [{ file: 'Sonata.pdf', jump, previous: 4 }] });
    expect(chip).toMatchObject({
      kind: 'jump', role: 'target', side: 'left', pageIndex: 1, box: SYSTEMS[2]!.box, mark: null, colorIndex: 1,
      otherFile: { file: 'Sonata.pdf', at: jump.from, side: 'right' }, label: 'Sonata.pdf 4 → 3 ×1',
    });
  });
});

describe('markersOnSlide', () => {
  const content = (kind: 'region' | 'filler-bottom', y: number) => ({
    kind, regionIndex: 0, pageIndex: 0, source: { x: 20, y, width: 460, height: 200 }, dest: { x: 0, y: 50, width: 460, height: 200 },
  });

  it('MRK-027 the chips of the systems of a slide move with them into slide space', () => {
    const markers = markersOf({ stops: [{ at: at(1) }], breaks: [{ at: at(2) }] });
    const [stop, ...rest] = markersOnSlide(markers, [content('region', 80)]);
    expect(rest).toEqual([]); // the break sits on a system that the slide does not show
    expect(stop).toMatchObject({ kind: 'stop', box: { x: -20, y: 70, width: 500, height: 100 } });
  });

  it('MRK-027 a system that only shows dimmed beside the slide gets no chip', () => {
    expect(markersOnSlide(markersOf({ stops: [{ at: at(1) }] }), [content('filler-bottom', 80)])).toEqual([]);
  });
});
