import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { MatGridList, MatGridTile } from '@angular/material/grid-list';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { readableOn } from '../../core';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import type { NoteColorTool, StyledTool } from '../../state/tool-settings.store';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { LongPressDirective } from '../../ui/long-press.directive';
import { ColorChooser } from './color-chooser';

/**
 * The palette of a tool: a tap on a color picks it, a long press opens the color chooser in its place. The highlighter has
 * its own colors; text and stamps use the pen's. Shared by the menus of all four. ANN-004, ANN-020, ANN-057
 */
@Component({
  selector: 'app-color-palette',
  imports: [ColorChooser, ControlledToggleDirective, LongPressDirective, MatButtonToggle, MatGridList, MatGridTile, MatIcon, TranslocoPipe],
  template: `
    @let index = editing();
    @if (index !== null) {
      <app-color-chooser [color]="colors()[index]!" (picked)="changeColor(index, $event)" (done)="edit(null)" />
    } @else {
      <mat-grid-list class="colors" cols="3" [rowHeight]="rowHeight" [gutterSize]="gutter" role="group" [attr.aria-label]="'a11y.toolColor' | transloco">
        @for (color of colors(); track $index) {
          <mat-grid-tile>
            <mat-button-toggle
              class="swatch cm-swatch"
              appLongPress
              #press="appLongPress"
              [appPressed]="$index === selected()"
              [aria-label]="'a11y.toolColor' | transloco"
              (appToggle)="pick(color, press)"
              (longPress)="openChooser($index)"
            >
              <span class="face">
                <span class="dot" [style.background]="color" [style.color]="checkOn(color)">
                  @if ($index === selected()) {
                    <mat-icon svgIcon="confirm" />
                  }
                </span>
              </span>
            </mat-button-toggle>
          </mat-grid-tile>
        }
      </mat-grid-list>
    }
  `,
  styles: `
    :host { display: contents; }
    .colors { width: calc(3 * var(--cm-toggle-cell) + 2 * var(--cm-dialog-gap)); }
    /* a long press opens the color chooser, not the browser's own menu or selection */
    .swatch { user-select: none; -webkit-touch-callout: none; }
    .face { display: inline-flex; justify-content: center; width: var(--cm-icon-size); vertical-align: middle; }
    /* the thin edge keeps a white dot apart from the surface */
    .dot {
      display: flex; flex: none; align-items: center; justify-content: center;
      width: var(--cm-swatch-dot); height: var(--cm-swatch-dot); border-radius: 50%;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cm-icon) 25%, transparent); /* white shows on the popup */
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColorPalette {
  readonly tool = input.required<StyledTool | NoteColorTool>();
  /** A color was picked. */
  readonly picked = output<void>();
  /** The chooser opened or closed: it takes the place of the whole menu. */
  readonly choosing = output<boolean>();

  private readonly settings = inject(ToolSettingsStore);
  protected readonly rowHeight = `${TUNABLES.layout.toggleCellPx}px`;
  protected readonly gutter = `${TUNABLES.layout.dialogGapPx}px`;
  protected readonly colors = computed(() => this.settings.palette(this.tool() === 'highlighter' ? 'highlighter' : 'pen'));
  /** The first palette color that the tool draws with; a palette may hold a color twice. */
  protected readonly selected = computed(() => this.colors().indexOf(this.settings.colorOf(this.tool())));
  /** ANN-020: the palette color the chooser is open for, else null. */
  protected readonly editing = signal<number | null>(null);

  protected checkOn(color: string): string {
    return readableOn(color, TUNABLES.colors.chooserCheck.dark, TUNABLES.colors.chooserCheck.light);
  }

  /** The click that ends a long press is not a pick. */
  protected pick(color: string, press: LongPressDirective): void {
    if (!press.consumeClick()) {
      void this.settings.setColor(this.tool(), color);
      this.picked.emit();
    }
  }

  protected openChooser(index: number): void {
    const color = this.colors()[index];
    if (color !== undefined) {
      void this.settings.setColor(this.tool(), color);
      this.edit(index);
    }
  }

  protected edit(index: number | null): void {
    this.editing.set(index);
    this.choosing.emit(index !== null);
  }

  protected changeColor(index: number, color: string): void {
    void this.settings.setPaletteColor(this.tool(), index, color);
  }
}
