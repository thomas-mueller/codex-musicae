import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { SlideNavStore } from '../../state/slide-nav.store';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { ValueStepper } from '../shell/value-stepper';

/**
 * ANN-039: the size of a new text, with a sample in the font and color it will have, as large as on screen (one px per point
 * without a slide); a sample larger than its box is clipped. No palette: text uses the pen color (ANN-021).
 */
@Component({
  selector: 'app-text-popup',
  imports: [ValueStepper],
  template: `
    <app-value-stepper
      testId="text-size"
      labelKey="a11y.textSize"
      [value]="settings.textSize()"
      [range]="range"
      (valueChange)="step($event)"
    />
    <span
      class="preview"
      data-testid="text-preview"
      aria-hidden="true"
      [style.color]="settings.setting('pen').color"
      [style.font-family]="fontFamily"
      [style.font-size.px]="previewPx()"
      [textContent]="sample"
    ></span>
  `,
  styles: `
    :host { display: flex; align-items: center; padding: var(--cm-dialog-gap); }
    /* no gap before the sample: the + button has room around its icon already */
    .preview {
      display: flex; align-items: center; overflow: hidden; white-space: nowrap; line-height: 1;
      max-width: calc(2 * var(--cm-touch-target)); height: var(--cm-touch-target); padding-right: var(--cm-dialog-gap);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextPopup {
  protected readonly settings = inject(ToolSettingsStore);
  private readonly nav = inject(SlideNavStore);
  protected readonly range = TUNABLES.textNote.size;
  protected readonly sample = TUNABLES.textNote.previewSample;
  protected readonly fontFamily = TUNABLES.textNote.fontFamily;
  protected readonly previewPx = computed(() => this.settings.textSize() * (this.nav.displayScale() * this.nav.view().zoom || 1));

  protected step(size: number): void {
    void this.settings.setTextSize(size);
  }
}
