import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { SlideNavStore } from '../../state/slide-nav.store';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { LongPressDirective } from '../../ui/long-press.directive';
import { ColorPalette } from './color-palette';
import { StampGlyph } from './stamp-glyph';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { MatGridList, MatGridTile } from '@angular/material/grid-list';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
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
  imports: [
    ColorPalette, ControlledToggleDirective, LabelDirective, LongPressDirective, MatButton, MatButtonToggle, MatGridList, MatGridTile, MatIcon, MatIconButton, StampGlyph,
    TranslocoPipe,
  ],
  template: `
    @if (all()) {
      <button matIconButton appLabel="stampBack" (click)="all.set(false)"><mat-icon svgIcon="stampBack" /></button>
      <div class="all" data-testid="stamp-list">
        <div class="symbols">
          @for (symbol of symbols; track symbol) {
            <mat-button-toggle
              class="cell"
              [appPressed]="symbol === settings.stamp()"
              [aria-label]="'a11y.stampSymbol' | transloco: { id: symbol }"
              [attr.data-testid]="'stamp-' + symbol"
              (appToggle)="pick(symbol)"
            >
              <span class="face"><app-stamp-glyph [symbol]="symbol" [span]="span" [emPx]="cellEmPx" /></span>
            </mat-button-toggle>
          }
        </div>
      </div>
    } @else {
      @if (palette()) {
        <app-color-palette tool="stamp" (picked)="palette.set(false)" (choosing)="choosing.set($event)" />
      } @else {
        <mat-grid-list class="three latest" cols="3" [rowHeight]="rowHeight" [gutterSize]="gutter">
          @for (symbol of settings.recentStamps(); track symbol) {
            <mat-grid-tile>
              <mat-button-toggle
                class="cell recent"
                [appPressed]="symbol === settings.stamp()"
                [aria-label]="'a11y.stampSymbol' | transloco: { id: symbol }"
                [attr.data-testid]="'stamp-' + symbol"
                (appToggle)="pick(symbol)"
              >
                <span class="face"><app-stamp-glyph [symbol]="symbol" [span]="span" [emPx]="cellEmPx" /></span>
              </mat-button-toggle>
            </mat-grid-tile>
          }
          <mat-grid-tile><button matIconButton appLabel="moreStamps" (click)="all.set(true)"><mat-icon svgIcon="moreStamps" /></button></mat-grid-tile>
        </mat-grid-list>
      }
      @if (!choosing()) {
        <div class="grid">
          <button matIconButton class="smaller" appLabel="smaller" disabledInteractive [disabled]="atMin()" (click)="step(-1)"><mat-icon svgIcon="minus" /></button>
          <button
            matButton
            type="button"
            class="preview cm-narrow"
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
    .three { width: calc(3 * var(--cm-toggle-cell) + 2 * var(--cm-dialog-gap)); }
    .grid { display: grid; grid-template-columns: repeat(3, var(--cm-toggle-cell)); gap: var(--cm-dialog-gap); justify-items: center; }
    /* ANN-058: one continuous grid that scrolls up and down only; the room of the scroll bar is kept beside it. */
    .all { max-height: 45vh; overflow: hidden auto; scrollbar-gutter: stable; }
    /* Not a grid list, whose number of columns is fixed: ANN-061 */
    .symbols { display: grid; grid-template-columns: repeat(5, var(--cm-toggle-cell)); gap: var(--cm-dialog-gap); justify-items: center; }
    :host(.filling) { width: 100%; }
    :host(.filling) .symbols { grid-template-columns: repeat(auto-fill, minmax(var(--cm-toggle-cell), 1fr)); }
    /* as wide as an icon, as a toggle's label expects (UIX-047); the stamp overflows into the padding */
    .face { display: inline-flex; justify-content: center; width: var(--cm-icon-size); vertical-align: middle; }
    app-stamp-glyph { flex: none; }
    /* a stamp larger than the cell is clipped */
    .preview { min-width: 0; width: 100%; height: var(--cm-touch-target); overflow: hidden; user-select: none; -webkit-touch-callout: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.filling]': 'fill() && all()' },
})
export class StampPopup {
  protected readonly settings = inject(ToolSettingsStore);
  private readonly nav = inject(SlideNavStore);
  protected readonly symbols = TUNABLES.stamps.symbols.map((symbol) => symbol.id);
  protected readonly span = TUNABLES.stamps.menuSpanEm;
  protected readonly rowHeight = `${TUNABLES.layout.toggleCellPx}px`;
  protected readonly gutter = `${TUNABLES.layout.dialogGapPx}px`;
  /** ANN-061: whether the full list takes all the width it is given, as in a sheet. */
  readonly fill = input(false);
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
