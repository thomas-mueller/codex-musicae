import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { SlideNavStore } from '../../state/slide-nav.store';
import { StyledTool, ToolSettingsStore, toolPresets, toolWidthRange } from '../../state/tool-settings.store';
import { IconButton } from '../shell/icon-button';

/** Color grid and thickness of the pen or the highlighter; every change applies and persists at once. ANN-002, ANN-004, ANN-022..ANN-025 */
@Component({
  selector: 'app-tool-popup',
  imports: [TranslocoPipe, IconButton],
  templateUrl: './tool-popup.html',
  styleUrl: './tool-popup.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolPopup {
  readonly tool = input.required<StyledTool>();
  protected readonly settings = inject(ToolSettingsStore);
  protected readonly colors = computed(() => toolPresets(this.tool()));
  protected readonly current = computed(() => this.settings.setting(this.tool()));
  /** ANN-023 */
  protected readonly atMin = computed(() => this.current().widthPt <= toolWidthRange(this.tool()).min);
  protected readonly atMax = computed(() => this.current().widthPt >= toolWidthRange(this.tool()).max);
  protected readonly style = computed(() => this.settings.style(this.tool()));
  private readonly nav = inject(SlideNavStore);
  /** ANN-025: the height of the preview line: the stroke as large as it is on screen; one px per point without a slide. */
  protected readonly previewPx = computed(() => this.current().widthPt * (this.nav.displayScale() * this.nav.view().zoom || 1));

  protected pickColor(color: string): void {
    void this.settings.setColor(this.tool(), color);
  }

  protected step(direction: 1 | -1): void {
    void this.settings.stepWidth(this.tool(), direction);
  }
}
