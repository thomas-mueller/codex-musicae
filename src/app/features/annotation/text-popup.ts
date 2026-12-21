import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { DrawSurfaces } from '../../input/draw-surface';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { ColorPalette } from './color-palette';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/**
 * ANN-039: the palette of the pen, then smaller, a sample and larger for the size of a new text; the sample is in the font
 * and color a new text will have, as large as on screen (one px per point without a slide), and clipped where it is larger
 * than its cell. A long press on a color opens the color chooser in place of the whole menu (ANN-057).
 */
@Component({
  selector: 'app-text-popup',
  imports: [ColorPalette, LabelDirective, MatIcon, MatIconButton],
  template: `
    <app-color-palette tool="text" (choosing)="choosing.set($event)" />
    @if (!choosing()) {
      <div class="row">
        <button matIconButton class="smaller" appLabel="smaller" disabledInteractive [disabled]="atMin()" (click)="step(-1)"><mat-icon svgIcon="minus" /></button>
        <span
          class="preview"
          data-testid="text-preview"
          aria-hidden="true"
          [style.color]="settings.colorOf('text')"
          [style.font-family]="fontFamily"
          [style.font-size.px]="previewPx()"
          [textContent]="sample"
        ></span>
        <button matIconButton class="larger" appLabel="larger" disabledInteractive [disabled]="atMax()" (click)="step(1)"><mat-icon svgIcon="plus" /></button>
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--cm-gap); padding: var(--cm-gap); width: max-content; max-width: 100%; box-sizing: border-box; }
    .row { display: grid; grid-template-columns: repeat(3, var(--cm-toggle-cell)); gap: var(--cm-gap); justify-items: center; align-items: center; }
    /* a sample larger than the cell is clipped */
    .preview {
      display: flex; align-items: center; justify-content: center;
      min-width: 0; width: 100%; height: var(--cm-touch-target); overflow: hidden; white-space: nowrap; line-height: 1; letter-spacing: normal;
      user-select: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextPopup {
  protected readonly settings = inject(ToolSettingsStore);
  private readonly surfaces = inject(DrawSurfaces);
  protected readonly sample = TUNABLES.textNote.previewSample;
  protected readonly fontFamily = TUNABLES.textNote.fontFamily;
  /** The color chooser takes the place of the whole popup. */
  protected readonly choosing = signal(false);
  protected readonly atMin = computed(() => this.settings.textSize() <= TUNABLES.textNote.size.min);
  protected readonly atMax = computed(() => this.settings.textSize() >= TUNABLES.textNote.size.max);
  protected readonly previewPx = computed(() => this.settings.textSize() * (this.surfaces.scale() || 1));

  protected step(direction: 1 | -1): void {
    void this.settings.setTextSize(this.settings.textSize() + direction * TUNABLES.textNote.size.step);
  }
}
