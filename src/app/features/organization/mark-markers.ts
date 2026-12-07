import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, input, output, signal, untracked, viewChildren } from '@angular/core';

import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { layoutMarkers, readableOn, sameMarkKey, withAlpha } from '../../core';
import type { MarkKey, MarkMarker, Rect, Size } from '../../core';
import { MatIcon } from '@angular/material/icon';
import type { IconKey } from '../../ui/icons/icon-key';
import { LongPressDirective } from '../../ui/long-press.directive';
import { markColor } from './mark-color';

/** Names the icon of a marker; for all but the jumps also the translation key of its name. */
function iconOf({ kind, role }: MarkMarker): IconKey {
  switch (kind) {
    case 'jump':
      return role === 'target' ? 'jumpEnd' : 'jump';
    case 'start':
      return 'startMark';
    case 'break':
      return 'slideBreak';
    case 'stop':
    case 'bookmark':
      return kind;
  }
}

interface DrawnMarker {
  readonly marker: MarkMarker;
  readonly icon: IconKey;
  readonly background: string;
  readonly foreground: string;
  readonly x: number;
  readonly y: number;
  readonly selected: boolean;
  /** The id of a jump of this file; null for every other chip. */
  readonly jumpId: number | null;
}

/**
 * The marker chips of one page (MRK-031, MRK-035): every chip takes the size its label needs, and `layoutMarkers` places
 * them from the measured sizes so that none covers another or leaves the page (MRK-030). A tap selects the mark (MRK-044),
 * except on a jump that another file holds and a break no mark made; a long press on a jump goes to its other end (MRK-050).
 */
@Component({
  selector: 'app-mark-markers',
  imports: [MatIcon, LongPressDirective, TranslocoPipe],
  template: `
    @for (drawn of drawn(); track drawn.marker.key) {
      @let marker = drawn.marker;
      <button
        #chip
        type="button"
        class="marker"
        appLongPress
        #press="appLongPress"
        data-marker
        [attr.data-testid]="marker.kind + '-marker'"
        [attr.data-key]="marker.key"
        [attr.data-jump-id]="drawn.jumpId"
        [attr.data-incoming]="marker.kind === 'jump' && marker.mark === null ? '' : null"
        [attr.data-role]="marker.role"
        [attr.data-side]="marker.side"
        [attr.aria-label]="marker.kind === 'jump' ? null : ('a11y.' + drawn.icon | transloco)"
        [class.large]="marker.kind === 'start' || marker.kind === 'stop'"
        [class.selected]="drawn.selected"
        [style.left.px]="drawn.x"
        [style.top.px]="drawn.y"
        [style.max-width.px]="maxWidth()"
        [style.background]="drawn.background"
        [style.color]="drawn.foreground"
        (click)="onClick($event, marker, press.consumeClick())"
        (longPress)="onLongPress(marker)"
      >
        <mat-icon class="icon" [class.turned]="marker.kind === 'jump'" [svgIcon]="drawn.icon" />
        @if (marker.label) {
          <span class="label" [attr.data-testid]="marker.kind + '-marker-label'">{{ marker.label }}</span>
        }
      </button>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .marker { position: absolute; display: flex; align-items: center; gap: var(--cm-marker-gap); box-sizing: border-box; width: max-content; padding: var(--cm-marker-padding); border: 0; border-radius: var(--cm-marker-radius); font-variant-numeric: tabular-nums; font-size: var(--cm-marker-font); text-align: start; cursor: pointer; pointer-events: auto; --cm-icon-size: var(--cm-marker-icon); }
    .marker.large { font-size: var(--cm-marker-large-font); --cm-icon-size: var(--cm-marker-large-icon); }
    .marker.selected { outline: var(--cm-gap-line) solid var(--cm-icon); }
    .icon { flex: none; }
    /* The split points toward the end of the PDF, the merge arrows come from its beginning. */
    .icon.turned { transform: rotate(var(--cm-marker-rotation)); }
    .label { min-width: 0; overflow-wrap: anywhere; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkMarkers {
  /** The markers of one page. */
  readonly markers = input<readonly MarkMarker[]>([]);
  readonly scale = input.required<number>();
  /** The page in CSS px. */
  readonly size = input.required<Size>();
  readonly selected = input<MarkKey | null>(null);
  /** A tap on the chip of a mark of this file. */
  readonly markerTap = output<MarkMarker>();
  /** Where the chips are, in CSS px of the page, by marker key: what the controls of a mark are placed beside (MRK-056). */
  readonly placed = output<ReadonlyMap<string, Rect>>();
  readonly markerLongPress = output<MarkMarker>();

  private readonly chips = viewChildren<ElementRef<HTMLElement>>('chip');
  /** Measured chip sizes by marker key: what the layout places. */
  private readonly measured = signal<ReadonlyMap<string, Size>>(new Map());

  protected readonly maxWidth = computed(() =>
    Math.max(0, Math.min(TUNABLES.layout.markerMaxWidthPx, this.size().width / 2 - 2 * TUNABLES.layout.markerGapPx)),
  );

  protected readonly drawn = computed<DrawnMarker[]>(() => {
    const scale = this.scale();
    const measured = this.measured();
    const selected = this.selected();
    const places = layoutMarkers(
      this.markers().map((marker) => ({
        key: marker.key,
        side: marker.side,
        centerY: (marker.box.y + marker.box.height / 2) * scale,
        width: measured.get(marker.key)?.width ?? 0,
        height: measured.get(marker.key)?.height ?? 0,
      })),
      this.size(),
      TUNABLES.layout.markerGapPx,
    );
    return this.markers().map((marker) => {
      const background = markColor(marker.kind, marker.colorIndex);
      return {
        marker,
        icon: iconOf(marker),
        // MRK-057: only the fill lets the print through; icon and label stay solid
        background: withAlpha(background, TUNABLES.colors.markerFillOpacity),
        foreground: readableOn(background, TUNABLES.colors.onAccent, TUNABLES.colors.iconDefault),
        x: places.get(marker.key)?.x ?? 0,
        y: places.get(marker.key)?.y ?? 0,
        selected: selected !== null && marker.mark !== null && sameMarkKey(selected, marker.mark),
        jumpId: marker.mark?.kind === 'jump' ? marker.mark.id : null,
      };
    });
  });

  constructor() {
    // Per rendered change of the labels or the width limit; the sizes do not depend on the places they lead to.
    afterRenderEffect(() => {
      this.drawn(); // the labels, the width limit and the places
      const next = new Map(
        this.chips().map(({ nativeElement: chip }) => [chip.dataset['key']!, { width: chip.offsetWidth, height: chip.offsetHeight }]),
      );
      untracked(() => {
        const old = this.measured();
        const same = old.size === next.size && [...next].every(([key, s]) => old.get(key)?.width === s.width && old.get(key)?.height === s.height);
        if (!same) {
          this.measured.set(next);
        }
        this.placed.emit(
          new Map(this.drawn().map(({ marker, x, y }) => [marker.key, { x, y, ...(next.get(marker.key) ?? { width: 0, height: 0 }) }])),
        );
      });
    });
  }

  protected onClick(event: Event, marker: MarkMarker, longPressed: boolean): void {
    event.stopPropagation();
    if (!longPressed && marker.mark !== null) {
      this.markerTap.emit(marker);
    }
  }

  protected onLongPress(marker: MarkMarker): void {
    if (marker.kind === 'jump') {
      this.markerLongPress.emit(marker);
    }
  }
}
