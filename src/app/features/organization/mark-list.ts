import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { refAt, sameMarkKey } from '../../core';
import type { MarkKey, MarkTool } from '../../core';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { MatIcon } from '@angular/material/icon';
import { injectMarkListEntries } from './mark-list-entries';
import type { MarkListEntry } from './mark-list-entries';
import { markColor } from './mark-color';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatList, MatListItem } from '@angular/material/list';
import { LabelDirective } from '../../ui/button/label.directive';

/** Popup id of the marks list (a sheet when compact, a side panel otherwise). */
export const POPUP_MARK_LIST = 'markList';

/**
 * ORG-021, MRK-040, MRK-059, MRK-043: the marks of the active document in playing order, labelled as their chips, then the
 * jumps of other files that arrive here. Tap scrolls to the item and selects it; the trash icon deletes it (MRK-059).
 * Nothing is edited here.
 */
@Component({
  selector: 'app-mark-list',
  imports: [LabelDirective, MatButton, MatIcon, MatIconButton, MatList, MatListItem, TranslocoPipe],
  template: `
    <mat-list class="cm-wrapping-list" role="list" data-testid="mark-list">
      @for (entry of entries(); track key(entry)) {
        <mat-list-item
          class="entry"
          role="listitem"
          data-testid="mark-list-entry"
          [attr.data-kind]="entry.kind"
          [attr.data-jump-id]="entry.kind === 'jump' ? entry.id : null"
          [attr.data-junction]="entry.junction"
          [class.unreached]="!entry.reached"
          [attr.aria-label]="'a11y.markListEntry' | transloco"
        >
          <span class="row">
            <button matButton type="button" class="go cm-plain" (click)="onTap(entry)">
              <span class="content">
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
              </span>
            </button>
            @if (entry.kind !== 'incoming') {
              <button matIconButton class="remove" data-testid="mark-list-delete" appLabel="delete" (click)="remove(entry)"><mat-icon svgIcon="delete" /></button>
            }
          </span>
        </mat-list-item>
      }
    </mat-list>
  `,
  styles: `
    :host { display: block; width: 100%; }
    /* beside a tool strip: a fixed width, and an empty list is still a visible, empty panel */
    :host(.panel) { box-sizing: border-box; width: var(--cm-mark-panel-width); min-height: var(--cm-touch-target); }
    .row { display: flex; align-items: center; }
    .entry.unreached { opacity: var(--cm-unreached-opacity); }
    /* the entry fills the row and starts at the left; a long label wraps */
    .go { flex: 1; min-width: 0; height: auto; min-height: var(--cm-touch-target); justify-content: start; }
    .content { display: flex; align-items: center; gap: var(--cm-file-entry-gap); text-align: start; font-variant-numeric: tabular-nums; }
    .dot { flex: none; width: var(--cm-dot); height: var(--cm-dot); border-radius: 50%; }
    .mark-icon { display: inline-flex; flex: none; }
    .text { min-width: 0; white-space: normal; overflow-wrap: anywhere; }
    .remove { flex: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.panel]': 'panel()' },
})
export class MarkList {
  /** A panel beside a tool strip, not a sheet. */
  readonly panel = input(false, { transform: booleanAttribute });
  private readonly view = inject(OrgViewStore);
  private readonly ui = inject(UiStore);
  /** Only the marks of this kind; none: all of them. The jumps of other files that arrive here are jumps. */
  readonly kind = input<MarkTool | null>(null);
  private readonly source = injectMarkListEntries();
  private readonly labels = this.source.labels;
  protected readonly entries = computed(() => {
    const kind = this.kind();
    return kind === null ? this.source.entries() : this.source.entries().filter((entry) => (entry.kind === 'incoming' ? 'jump' : entry.kind) === kind);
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

  /** The sheet would cover the bar the list scrolls to, so it closes when compact. */
  protected onTap(entry: MarkListEntry): void {
    const doc = this.view.document();
    if (doc === null) {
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
