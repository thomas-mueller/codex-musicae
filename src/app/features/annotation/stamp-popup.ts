import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { SlideNavStore } from '../../state/slide-nav.store';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { IconButton } from '../shell/icon-button';
import { StampGlyph } from './stamp-glyph';

/** The symbols of the list, group by group, in the order of the list. */
const GROUPS: readonly (readonly string[])[] = Object.values(
  TUNABLES.stamps.symbols.reduce<Record<string, string[]>>((groups, { id, group }) => {
    (groups[group] ??= []).push(id);
    return groups;
  }, {}),
);

/**
 * ANN-047: the menu of the stamp tool, laid out as that of the pen: the latest used stamps and "more" in two rows of three,
 * below them smaller, a sample as large as a new stamp is on screen, and larger (ANN-033). "More" shows every stamp,
 * grouped without names, in place of the menu; picking one goes back. The menu stays open after a pick.
 */
@Component({
  selector: 'app-stamp-popup',
  imports: [IconButton, StampGlyph, TranslocoPipe],
  template: `
    @if (all()) {
      <button appIconButton icon="stampBack" labelKey="stampBack" (pressed)="all.set(false)"></button>
      <div class="all" data-testid="stamp-list">
        @for (group of groups; track $index) {
          <div class="group">
            @for (symbol of group; track symbol) {
              <button
                type="button"
                class="cell"
                [class.toggled]="symbol === settings.stamp()"
                [attr.aria-pressed]="symbol === settings.stamp()"
                [attr.aria-label]="'a11y.stampSymbol' | transloco: { id: symbol }"
                [attr.data-testid]="'stamp-' + symbol"
                (click)="pick(symbol)"
              >
                <app-stamp-glyph [symbol]="symbol" [span]="span" [emPx]="cellEmPx" />
              </button>
            }
          </div>
        }
      </div>
    } @else {
      <div class="grid">
        @for (symbol of settings.recentStamps(); track symbol) {
          <button
            type="button"
            class="cell recent"
            [class.toggled]="symbol === settings.stamp()"
            [attr.aria-pressed]="symbol === settings.stamp()"
            [attr.aria-label]="'a11y.stampSymbol' | transloco: { id: symbol }"
            [attr.data-testid]="'stamp-' + symbol"
            (click)="pick(symbol)"
          >
            <app-stamp-glyph [symbol]="symbol" [span]="span" [emPx]="cellEmPx" />
          </button>
        }
        <button appIconButton icon="moreStamps" labelKey="moreStamps" (pressed)="all.set(true)"></button>
        <button appIconButton class="smaller" icon="minus" labelKey="smaller" [disabled]="atMin()" (pressed)="step(-1)"></button>
        <span class="preview" data-testid="stamp-preview" aria-hidden="true" [style.color]="settings.setting('pen').color">
          <app-stamp-glyph [symbol]="settings.stamp()" [emPx]="previewEmPx()" />
        </span>
        <button appIconButton class="larger" icon="plus" labelKey="larger" [disabled]="atMax()" (pressed)="step(1)"></button>
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--cm-dialog-gap); padding: var(--cm-dialog-gap); width: max-content; max-width: 100%; box-sizing: border-box; }
    .grid { display: grid; grid-template-columns: repeat(3, var(--cm-touch-target)); gap: var(--cm-dialog-gap); }
    .all { display: flex; flex-direction: column; gap: calc(2 * var(--cm-dialog-gap)); max-height: 45vh; overflow-y: auto; }
    .group { display: grid; grid-template-columns: repeat(5, var(--cm-touch-target)); gap: var(--cm-dialog-gap); }
    .cell {
      box-sizing: border-box; width: var(--cm-touch-target); height: var(--cm-touch-target); padding: 0; border: 0;
      border-radius: var(--cm-popup-radius); background: transparent; color: inherit; cursor: pointer;
    }
    .cell { display: inline-flex; align-items: center; justify-content: center; }
    .cell.toggled { box-shadow: inset 0 0 0 3px var(--cm-accent); }
    /* a stamp larger than the cell is clipped */
    .preview { display: flex; align-items: center; justify-content: center; height: var(--cm-touch-target); overflow: hidden; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StampPopup {
  protected readonly settings = inject(ToolSettingsStore);
  private readonly nav = inject(SlideNavStore);
  protected readonly groups = GROUPS;
  protected readonly span = TUNABLES.stamps.menuSpanEm;
  protected readonly all = signal(false);
  protected readonly atMin = computed(() => this.settings.stampSize() <= TUNABLES.stamps.size.min);
  protected readonly atMax = computed(() => this.settings.stampSize() >= TUNABLES.stamps.size.max);
  protected readonly cellEmPx = TUNABLES.layout.minTouchTargetPx / TUNABLES.stamps.menuSpanEm;
  /** The stamp as large as on screen; one px per point without a slide. */
  protected readonly previewEmPx = computed(() => this.settings.stampSize() * (this.nav.displayScale() * this.nav.view().zoom || 1));

  protected pick(symbol: string): void {
    void this.settings.setStamp(symbol);
    this.all.set(false);
  }

  protected step(direction: 1 | -1): void {
    void this.settings.setStampSize(this.settings.stampSize() + direction * TUNABLES.stamps.size.step);
  }
}
