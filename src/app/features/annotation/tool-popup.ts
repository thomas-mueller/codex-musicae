import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { SlideNavStore } from '../../state/slide-nav.store';
import { StyledTool, ToolSettingsStore, toolWidthRange } from '../../state/tool-settings.store';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

import { LabelDirective } from '../../ui/button/label.directive';
import { ColorPalette } from './color-palette';

/** Palette and thickness of the pen or the highlighter; every change applies and persists at once. ANN-002, ANN-004, ANN-020, ANN-022..ANN-025 */
@Component({
  selector: 'app-tool-popup',
  imports: [ColorPalette, LabelDirective, MatIcon, MatIconButton, TranslocoPipe],
  templateUrl: './tool-popup.html',
  styleUrl: './tool-popup.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolPopup {
  readonly tool = input.required<StyledTool>();
  protected readonly settings = inject(ToolSettingsStore);
  protected readonly current = computed(() => this.settings.setting(this.tool()));
  /** The color chooser takes the place of the whole popup. */
  protected readonly choosing = signal(false);
  /** ANN-023 */
  protected readonly atMin = computed(() => this.current().widthPt <= toolWidthRange(this.tool()).min);
  protected readonly atMax = computed(() => this.current().widthPt >= toolWidthRange(this.tool()).max);
  protected readonly style = computed(() => this.settings.style(this.tool()));
  private readonly nav = inject(SlideNavStore);
  /** ANN-025: the height of the preview line: the stroke as large as it is on screen; one px per point without a slide. */
  protected readonly previewPx = computed(() => this.current().widthPt * (this.nav.displayScale() * this.nav.view().zoom || 1));

  protected step(direction: 1 | -1): void {
    void this.settings.stepWidth(this.tool(), direction);
  }
}
