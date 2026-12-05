import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { jumpColorIndex, printIndex, refAt, sameMarkKey } from '../../core';
import type { PositionInput, MarkKey, MarkPosition, MarkPositions, SystemRef } from '../../core';
import { SessionStore } from '../../state/session.store';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { MatIcon } from '@angular/material/icon';
import { documentMarkers } from './document-markers';
import { markColor } from './mark-color';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';

/** Popup id of the marks list (a sheet when compact, a side panel otherwise). */
export const POPUP_MARK_LIST = 'markList';

const HALF_TURN_DEG = 180;

/** ORG-018, ORG-021: playing-order numbers around a mark; null = none there (start / end of the order) or not reached. */
interface Around {
  readonly previous: number | null;
  readonly next: number | null;
  /** False if the mark is never reached in the playing order (listed at the end, dimmed, numbers unknown). */
  readonly reached: boolean;
}

type MarkListEntry =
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

/** ORG-021: a leftward swipe of at least `markListSwipeMinPx`, no steeper than `gestures.swipeMaxAngleDeg` from horizontal. */
export function isSwipeLeft(dx: number, dy: number): boolean {
  const maxSlope = Math.tan((TUNABLES.gestures.swipeMaxAngleDeg * Math.PI) / HALF_TURN_DEG);
  return dx <= -TUNABLES.layout.markListSwipeMinPx && Math.abs(dy) <= Math.abs(dx) * maxSlope;
}

/**
 * ORG-021, MRK-040, MRK-042, MRK-043: the marks of the active document in playing order, labelled as their chips, then the
 * jumps of other files that arrive here. Tap scrolls to the item and selects it; the trash icon or a swipe to the left
 * deletes it. Nothing is edited here.
 */
@Component({
  selector: 'app-mark-list',
  imports: [LabelDirective, MatIcon, MatIconButton, TranslocoPipe],
  template: `
    <div class="list" role="list" data-testid="mark-list">
      @for (entry of entries(); track key(entry)) {
        <div
          class="entry"
          role="listitem"
          data-testid="mark-list-entry"
          [attr.data-kind]="entry.kind"
          [attr.data-jump-id]="entry.kind === 'jump' ? entry.id : null"
          [attr.data-junction]="entry.junction"
          [class.unreached]="!entry.reached"
          [attr.aria-label]="'a11y.markListEntry' | transloco"
          (pointerdown)="onDown($event)"
          (pointerup)="onUp($event, entry)"
          (click)="onTap(entry)"
        >
          @if (entry.kind === 'incoming') {
            <span class="mark-icon" data-testid="mark-list-icon" [style.color]="color(entry)"><mat-icon svgIcon="jumpEnd" /></span>
          } @else if (entry.kind === 'jump') {
            <span class="dot" data-testid="mark-list-dot" [style.background]="color(entry)"></span>
          } @else {
            <span class="mark-icon" data-testid="mark-list-icon" [style.color]="color(entry)">
              <mat-icon [svgIcon]="entry.kind === 'break' ? 'slideBreak' : entry.kind === 'start' ? 'startMark' : entry.kind" />
            </span>
          }
          <span class="text" data-testid="mark-list-label">{{ label(entry) }}</span>
          @if (entry.kind !== 'incoming') {
            <button matIconButton data-testid="mark-list-delete" appLabel="delete" (click)="$event.stopPropagation(); remove(entry)"><mat-icon svgIcon="delete" /></button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; width: 100%; }
    .list { display: flex; flex-direction: column; }
    .entry { display: flex; align-items: center; gap: var(--cm-file-entry-gap); min-height: var(--cm-touch-target); padding: 0 var(--cm-file-entry-gap); font-variant-numeric: tabular-nums; touch-action: pan-y; }
    .entry.unreached { opacity: var(--cm-unreached-opacity); }
    .dot { flex: none; width: var(--cm-dot); height: var(--cm-dot); border-radius: 50%; }
    .mark-icon { display: inline-flex; flex: none; }
    .text { min-width: 0; overflow-wrap: anywhere; }
    .entry button { margin-left: auto; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkList {
  private readonly view = inject(OrgViewStore);
  private readonly ui = inject(UiStore);
  private readonly session = inject(SessionStore);
  private startX = 0;
  private startY = 0;
  private swiped = false;

  protected readonly entries = computed(() => {
    const doc = this.view.document();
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
    const incoming = this.labels()
      .filter((marker) => marker.mark === null)
      .flatMap((marker): MarkListEntry[] => {
        const system = doc.systems().find((s) => s.pageIndex === marker.pageIndex && s.box === marker.box);
        return system === undefined
          ? []
          : [{ kind: 'incoming', junction: system.index - 1, marker: marker.key, colorIndex: marker.colorIndex, reached: true }];
      });
    return [...own, ...incoming];
  });

  private readonly labels = computed(() => {
    const doc = this.view.document();
    return doc === null ? [] : documentMarkers(doc, this.session);
  });

  /** MRK-031: the label of the chip of the mark. */
  protected label(entry: MarkListEntry): string {
    if (entry.kind === 'incoming') {
      return this.labels().find((marker) => marker.key === entry.marker)?.label ?? '';
    }
    const mark = this.keyOf(entry);
    return (mark && this.labels().find((marker) => marker.mark !== null && sameMarkKey(marker.mark, mark))?.label) ?? '';
  }

  protected key(entry: MarkListEntry): string {
    if (entry.kind === 'incoming') {
      return entry.marker;
    }
    return entry.kind === 'jump' || entry.kind === 'bookmark' ? `${entry.kind}:${entry.id}` : `${entry.kind}:${entry.junction}`;
  }

  protected color(entry: MarkListEntry): string {
    const colorIndex = 'colorIndex' in entry ? entry.colorIndex : 0;
    return markColor(entry.kind === 'incoming' ? 'jump' : entry.kind, colorIndex);
  }

  /** The mark of an entry; null where its system is not there, and for a mark of another file. */
  private keyOf(entry: MarkListEntry): MarkKey | null {
    const doc = this.view.document();
    if (entry.kind === 'incoming') {
      return null;
    }
    if (entry.kind === 'jump' || entry.kind === 'bookmark') {
      return { kind: entry.kind, id: entry.id };
    }
    if (entry.kind === 'start') {
      return { kind: 'start' };
    }
    // junction k of a stop or break is the right side of system k
    const at = doc === null ? null : refAt(entry.junction, doc.pageSystemCounts());
    return at === null ? null : { kind: entry.kind, at };
  }

  protected onDown(event: PointerEvent): void {
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.swiped = false;
  }

  protected onUp(event: PointerEvent, entry: MarkListEntry): void {
    if (isSwipeLeft(event.clientX - this.startX, event.clientY - this.startY)) {
      this.swiped = true;
      this.remove(entry);
    }
  }

  /** The sheet would cover the bar the list scrolls to, so it closes when compact. */
  protected onTap(entry: MarkListEntry): void {
    const doc = this.view.document();
    if (this.swiped || doc === null) {
      return;
    }
    this.view.scrollToJunction(doc.bars(), entry.junction);
    const mark = this.keyOf(entry);
    if (mark !== null) {
      this.ui.select(mark);
    } else {
      this.ui.deselect();
    }
    if (this.ui.sizeClass() === 'compact') {
      this.ui.closePopup();
    }
  }

  protected remove(entry: MarkListEntry): void {
    const mark = this.keyOf(entry);
    if (mark !== null) {
      this.view.document()?.removeMark(mark);
    }
  }
}
