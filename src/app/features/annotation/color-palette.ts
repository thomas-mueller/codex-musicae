import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ToolSettingsStore } from '../../state/tool-settings.store';
import type { NoteColorTool, StyledTool } from '../../state/tool-settings.store';
import { LongPressDirective } from '../organization/long-press.directive';
import { ColorChooser } from './color-chooser';

/**
 * The palette of a tool: a tap on a color picks it, a long press opens the color chooser in its place. The highlighter has
 * its own colors; text and stamps use the pen's. Shared by the menus of all four. ANN-004, ANN-020, ANN-057
 */
@Component({
  selector: 'app-color-palette',
  imports: [TranslocoPipe, LongPressDirective, ColorChooser],
  template: `
    @let index = editing();
    @if (index !== null) {
      <app-color-chooser [color]="colors()[index]!" (picked)="changeColor(index, $event)" (done)="edit(null)" />
    } @else {
      <div class="colors" role="group" [attr.aria-label]="'a11y.toolColor' | transloco">
        @for (color of colors(); track $index) {
          <button
            type="button"
            class="swatch"
            appLongPress
            #press="appLongPress"
            [class.toggled]="$index === selected()"
            [attr.aria-pressed]="$index === selected()"
            [attr.aria-label]="'a11y.toolColor' | transloco"
            [style.background]="color"
            (click)="pick(color, press)"
            (longPress)="openChooser($index)"
          ></button>
        }
      </div>
    }
  `,
  styles: `
    :host { display: contents; }
    .colors { display: grid; grid-template-columns: repeat(3, var(--cm-touch-target)); gap: var(--cm-dialog-gap); }
    .swatch {
      box-sizing: border-box;
      width: var(--cm-touch-target);
      height: var(--cm-touch-target);
      padding: 0;
      border: 0;
      border-radius: var(--cm-popup-radius);
      background: transparent;
      cursor: pointer;
      /* a long press opens the color chooser, not the browser's own menu or selection */
      user-select: none;
      -webkit-touch-callout: none;
    }
    /* ANN-059: the selected one has the rings of the highlighter cursor: the light one keeps the dark one apart from dark colors. */
    .swatch.toggled {
      box-shadow: 0 0 0 var(--cm-cursor-line) var(--cm-cursor-ring-light), 0 0 0 calc(2 * var(--cm-cursor-line)) var(--cm-cursor-ring-dark);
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
  protected readonly colors = computed(() => this.settings.palette(this.tool() === 'highlighter' ? 'highlighter' : 'pen'));
  /** The first palette color that the tool draws with; a palette may hold a color twice. */
  protected readonly selected = computed(() => this.colors().indexOf(this.settings.colorOf(this.tool())));
  /** ANN-020: the palette color the chooser is open for, else null. */
  protected readonly editing = signal<number | null>(null);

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
