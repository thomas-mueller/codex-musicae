import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { SlideNavStore } from '../../state/slide-nav.store';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { LongPressDirective } from '../../ui/long-press.directive';
import { ColorPalette } from './color-palette';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/**
 * ANN-039: smaller, a sample and larger for the size of a new text; the sample is in the font and color a new text will
 * have, as large as on screen (one px per point without a slide), and clipped where it is larger than its cell. A long
 * press on it shows the palette above (ANN-057); picking a color, or another long press, hides it.
 */
@Component({
  selector: 'app-text-popup',
  imports: [ColorPalette, LabelDirective, LongPressDirective, MatIcon, MatIconButton, TranslocoPipe],
  template: `
    @if (palette()) {
      <app-color-palette tool="text" (picked)="palette.set(false)" (choosing)="choosing.set($event)" />
    }
    @if (!choosing()) {
      <div class="row">
        <button matIconButton class="smaller" appLabel="smaller" disabledInteractive [disabled]="atMin()" (click)="step(-1)"><mat-icon svgIcon="minus" /></button>
        <button
          type="button"
          class="preview"
          data-testid="text-preview"
          appLongPress
          [attr.aria-label]="'a11y.toolColor' | transloco"
          [style.color]="settings.colorOf('text')"
          [style.font-family]="fontFamily"
          [style.font-size.px]="previewPx()"
          [textContent]="sample"
          (longPress)="togglePalette()"
        ></button>
        <button matIconButton class="larger" appLabel="larger" disabledInteractive [disabled]="atMax()" (click)="step(1)"><mat-icon svgIcon="plus" /></button>
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--cm-dialog-gap); padding: var(--cm-dialog-gap); width: max-content; max-width: 100%; box-sizing: border-box; }
    .row { display: grid; grid-template-columns: repeat(3, var(--cm-touch-target)); gap: var(--cm-dialog-gap); }
    .preview {
      display: flex; align-items: center; justify-content: center; overflow: hidden; white-space: nowrap; line-height: 1;
      height: var(--cm-touch-target); padding: 0; border: 0; background: transparent; cursor: pointer;
      user-select: none; -webkit-touch-callout: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextPopup {
  protected readonly settings = inject(ToolSettingsStore);
  private readonly nav = inject(SlideNavStore);
  protected readonly sample = TUNABLES.textNote.previewSample;
  protected readonly fontFamily = TUNABLES.textNote.fontFamily;
  protected readonly palette = signal(false);
  /** The color chooser takes the place of the whole popup. */
  protected readonly choosing = signal(false);
  protected readonly atMin = computed(() => this.settings.textSize() <= TUNABLES.textNote.size.min);
  protected readonly atMax = computed(() => this.settings.textSize() >= TUNABLES.textNote.size.max);
  protected readonly previewPx = computed(() => this.settings.textSize() * (this.nav.displayScale() * this.nav.view().zoom || 1));

  protected step(direction: 1 | -1): void {
    void this.settings.setTextSize(this.settings.textSize() + direction * TUNABLES.textNote.size.step);
  }

  protected togglePalette(): void {
    this.palette.update((shown) => !shown);
  }
}
