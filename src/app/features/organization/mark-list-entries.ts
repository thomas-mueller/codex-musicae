import { computed, inject } from '@angular/core';
import type { Signal } from '@angular/core';
import { translateSignal } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { jumpColorIndex, printIndex } from '../../core';
import type { MarkMarker, MarkPosition, MarkPositions, PositionInput, SystemRef } from '../../core';
import { OrgViewStore } from '../../state/org-view.store';
import { SessionStore } from '../../state/session.store';
import { documentMarkers } from './document-markers';

/** ORG-018, ORG-021: playing-order numbers around a mark; null = none there (start / end of the order) or not reached. */
interface Around {
  readonly previous: number | null;
  readonly next: number | null;
  /** False if the mark is never reached in the playing order (listed at the end, dimmed, numbers unknown). */
  readonly reached: boolean;
}

export type MarkListEntry =
  | ({ readonly kind: 'jump'; readonly id: number; readonly junction: number; readonly pass: number; readonly colorIndex: number } & Around)
  | ({ readonly kind: 'bookmark'; readonly id: number; readonly junction: number; readonly colorIndex: number } & Around)
  | ({ readonly kind: 'start'; readonly junction: number } & Around)
  | ({ readonly kind: 'break'; readonly junction: number } & Around)
  | ({ readonly kind: 'stop'; readonly junction: number } & Around)
  /** A jump that another file holds and that arrives here (MRK-041): listed last, neither selected nor deleted here. */
  | { readonly kind: 'incoming'; readonly junction: number; readonly marker: string; readonly colorIndex: number; readonly reached: true };

/** The marks the junction view does not hold, each with the junction before its system. */
interface LeftMarks {
  readonly start: number | null;
  readonly bookmarks: readonly { readonly id: number; readonly junction: number; readonly colorIndex: number }[];
}
const NO_LEFT_MARKS: LeftMarks = { start: null, bookmarks: [] };

const UNREACHED: Around = { previous: null, next: null, reached: false };
const reachedAround = (position: MarkPosition): Around => ({ previous: position.previous, next: position.next, reached: true });

/** Tie-break among marks met at the same arrival: the break, the jump that leaves or the bookmark reached, then the stop. */
const KIND_RANK = { break: 0, jump: 1, bookmark: 2, stop: 3 } as const;
/** Order of the unreached tail: jumps, bookmarks, then breaks, then stops. */
const UNREACHED_RANK = { jump: 0, bookmark: 1, break: 2, stop: 3 } as const;

/**
 * ORG-021, MRK-046, MRK-048, MRK-049: the start mark first; then jumps, bookmarks, slide breaks and stops in the order of the final playing order (`markPositions`): a break where its
 * junction is first reached, a jump where it fires, a stop where it ends the order. Marks that are never reached (after a stop,
 * shadowed by an earlier jump with the same origin and pass, never arrived at) follow at the end: jumps in creation order,
 * then breaks, then stops by junction.
 */
export function markListEntries(
  marks: PositionInput,
  positions: MarkPositions,
  paletteSize: number,
  left: LeftMarks = NO_LEFT_MARKS,
): MarkListEntry[] {
  const keyed: { key: number; rank: number; order: number; entry: MarkListEntry }[] = [];
  const unreached: { rank: number; order: number; entry: MarkListEntry }[] = [];
  const place = (position: MarkPosition | undefined, kind: keyof typeof KIND_RANK, order: number, make: (around: Around) => MarkListEntry): void => {
    if (position === undefined) {
      unreached.push({ rank: UNREACHED_RANK[kind], order, entry: make(UNREACHED) });
    } else {
      keyed.push({ key: position.index, rank: KIND_RANK[kind], order, entry: make(reachedAround(position)) });
    }
  };
  for (const jump of marks.jumps) {
    place(positions.jumps.get(jump.id), 'jump', jump.id, (around) => ({
      kind: 'jump',
      id: jump.id,
      junction: jump.origin,
      pass: jump.pass,
      colorIndex: jumpColorIndex(jump.id, paletteSize),
      ...around,
    }));
  }
  for (const { id, junction, colorIndex } of left.bookmarks) {
    place(positions.bookmarks.get(junction), 'bookmark', id, (around) => ({ kind: 'bookmark', id, junction, colorIndex, ...around }));
  }
  for (const junction of marks.breaks) {
    place(positions.breaks.get(junction), 'break', junction, (around) => ({ kind: 'break', junction, ...around }));
  }
  for (const junction of marks.stops) {
    place(positions.stops.get(junction), 'stop', junction, (around) => ({ kind: 'stop', junction, ...around }));
  }
  keyed.sort((a, b) => a.key - b.key || a.rank - b.rank || a.order - b.order);
  unreached.sort((a, b) => a.rank - b.rank || a.order - b.order);
  const first: MarkListEntry[] = left.start === null ? [] : [{ kind: 'start', junction: left.start, previous: null, next: null, reached: true }];
  return [...first, ...[...keyed, ...unreached].map((item) => item.entry)];
}

/**
 * ORG-021, MRK-040, MRK-043: the entries of the marks list of the active document (its own marks in playing order, then the
 * jumps of other files that arrive here) and the markers whose labels they show. The list and the mark tools read the same.
 */
export function injectMarkListEntries(): { readonly entries: Signal<MarkListEntry[]>; readonly labels: Signal<readonly MarkMarker[]> } {
  const view = inject(OrgViewStore);
  const session = inject(SessionStore);
  const pagePrefix = translateSignal('mark.page');
  const labels = computed(() => {
    const doc = view.document();
    return doc === null ? [] : documentMarkers(doc, session, pagePrefix());
  });
  const entries = computed(() => {
    const doc = view.document();
    if (doc === null) {
      return [];
    }
    const { start, bookmarks } = doc.systemMarks();
    const counts = doc.pageSystemCounts();
    const before = (at: SystemRef): number | null => {
      const index = printIndex(at, counts);
      return index === null ? null : index - 1;
    };
    const left: LeftMarks = {
      start: start === null ? null : before(start.at),
      bookmarks: bookmarks.flatMap(({ id, at }) => {
        const junction = before(at);
        return junction === null ? [] : [{ id, junction, colorIndex: (id - 1) % TUNABLES.colors.bookmarkPalette.length }];
      }),
    };
    const own = markListEntries(doc.positionInput(), doc.markPositions(), TUNABLES.colors.jumpPalette.length, left);
    const incoming = labels()
      .filter((marker) => marker.mark === null)
      .flatMap((marker): MarkListEntry[] => {
        const system = doc.systems().find((s) => s.pageIndex === marker.pageIndex && s.box === marker.box);
        return system === undefined
          ? []
          : [{ kind: 'incoming', junction: system.index - 1, marker: marker.key, colorIndex: marker.colorIndex, reached: true }];
      });
    return [...own, ...incoming];
  });
  return { entries, labels };
}
