import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { SlideNavStore } from '../../state/slide-nav.store';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { LongPressDirective } from '../../ui/long-press.directive';
import { ColorPalette } from './color-palette';
import { StampGlyph } from './stamp-glyph';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/**
 * ANN-047: the menu of the stamp tool, laid out as that of the pen: the latest used stamps and "more" in two rows of three,
 * below them smaller, a sample as large as a new stamp is on screen, and larger (ANN-033). A long press on the sample shows
 * the palette in place of the two rows of stamps (ANN-057). "More" shows every stamp
 * in one grid, in place of the menu; picking one goes back. The menu stays open after a pick.
 */
@Component({
  selector: 'app-stamp-popup',
  imports: [ColorPalette, LabelDirective, LongPressDirective, MatIcon, MatIconButton, StampGlyph, TranslocoPipe],
  template: `
    @if (all()) {
      <button matIconButton appLabel="stampBack" (click)="all.set(false)"><mat-icon svgIcon="stampBack" /></button>
      <div class="all" data-testid="stamp-list">
        @for (symbol of symbols; track symbol) {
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
    } @else {
      @if (palette()) {
        <app-color-palette tool="stamp" (picked)="palette.set(false)" (choosing)="choosing.set($event)" />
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
          <button matIconButton appLabel="moreStamps" (click)="all.set(true)"><mat-icon svgIcon="moreStamps" /></button>
        </div>
      }
      @if (!choosing()) {
        <div class="grid">
          <button matIconButton class="smaller" appLabel="smaller" disabledInteractive [disabled]="atMin()" (click)="step(-1)"><mat-icon svgIcon="minus" /></button>
          <button
            type="button"
            class="preview"
            data-testid="stamp-preview"
            appLongPress
            [attr.aria-label]="'a11y.toolColor' | transloco"
            [style.color]="settings.colorOf('stamp')"
            (longPress)="togglePalette()"
          >
            <app-stamp-glyph [symbol]="settings.stamp()" [emPx]="previewEmPx()" />
          </button>
          <button matIconButton class="larger" appLabel="larger" disabledInteractive [disabled]="atMax()" (click)="step(1)"><mat-icon svgIcon="plus" /></button>
        </div>
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--cm-dialog-gap); padding: var(--cm-dialog-gap); width: max-content; max-width: 100%; box-sizing: border-box; }
    .grid { display: grid; grid-template-columns: repeat(3, var(--cm-touch-target)); gap: var(--cm-dialog-gap); }
    /* ANN-058: one continuous grid that scrolls up and down only; the room of the scroll bar is kept beside it. */
    .all {
      display: grid; grid-template-columns: repeat(5, var(--cm-touch-target)); gap: var(--cm-dialog-gap);
      max-height: 45vh; overflow: hidden auto; scrollbar-gutter: stable;
    }
    .cell {
      box-sizing: border-box; width: var(--cm-touch-target); height: var(--cm-touch-target); padding: 0; border: 0;
      border-radius: var(--cm-popup-radius); background: transparent; color: inherit; cursor: pointer;
    }
    .cell { display: inline-flex; align-items: center; justify-content: center; }
    /* ANN-059: the thin dark ring of the highlighter cursor */
    .cell.toggled { box-shadow: inset 0 0 0 var(--cm-cursor-line) var(--cm-cursor-ring-dark); }
    /* a stamp larger than the cell is clipped */
    .preview {
      display: flex; align-items: center; justify-content: center; height: var(--cm-touch-target); overflow: hidden;
      padding: 0; border: 0; background: transparent; cursor: pointer; user-select: none; -webkit-touch-callout: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StampPopup {
  protected readonly settings = inject(ToolSettingsStore);
  private readonly nav = inject(SlideNavStore);
  protected readonly symbols = TUNABLES.stamps.symbols.map((symbol) => symbol.id);
  protected readonly span = TUNABLES.stamps.menuSpanEm;
  protected readonly all = signal(false);
  protected readonly palette = signal(false);
  /** The color chooser takes the place of the whole menu. */
  protected readonly choosing = signal(false);
  protected readonly atMin = computed(() => this.settings.stampSize() <= TUNABLES.stamps.size.min);
  protected readonly atMax = computed(() => this.settings.stampSize() >= TUNABLES.stamps.size.max);
  protected readonly cellEmPx = TUNABLES.layout.minTouchTargetPx / TUNABLES.stamps.menuSpanEm;
  /** The stamp as large as on screen; one px per point without a slide. */
  protected readonly previewEmPx = computed(() => this.settings.stampSize() * (this.nav.displayScale() * this.nav.view().zoom || 1));

  protected togglePalette(): void {
    this.palette.update((shown) => !shown);
  }

  protected pick(symbol: string): void {
    void this.settings.setStamp(symbol);
    this.all.set(false);
  }

  protected step(direction: 1 | -1): void {
    void this.settings.setStampSize(this.settings.stampSize() + direction * TUNABLES.stamps.size.step);
  }
}
