import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { SlideNavStore } from '../../state/slide-nav.store';
import { StyledTool, ToolSettingsStore, toolWidthRange } from '../../state/tool-settings.store';
import { LongPressDirective } from '../organization/long-press.directive';
import { IconButton } from '../shell/icon-button';
import { ColorChooser } from './color-chooser';

/** Palette and thickness of the pen or the highlighter; every change applies and persists at once. A long press on a color opens the color chooser instead. ANN-002, ANN-004, ANN-020, ANN-022..ANN-025 */
@Component({
  selector: 'app-tool-popup',
  imports: [TranslocoPipe, IconButton, LongPressDirective, ColorChooser],
  templateUrl: './tool-popup.html',
  styleUrl: './tool-popup.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolPopup {
  readonly tool = input.required<StyledTool>();
  protected readonly settings = inject(ToolSettingsStore);
  protected readonly colors = computed(() => this.settings.palette(this.tool()));
  protected readonly current = computed(() => this.settings.setting(this.tool()));
  /** The first palette color that the tool draws with; a palette may hold a color twice. */
  protected readonly selected = computed(() => this.colors().indexOf(this.current().color));
  /** ANN-020: the palette color the chooser is open for, else null. */
  protected readonly editing = signal<number | null>(null);
  /** ANN-023 */
  protected readonly atMin = computed(() => this.current().widthPt <= toolWidthRange(this.tool()).min);
  protected readonly atMax = computed(() => this.current().widthPt >= toolWidthRange(this.tool()).max);
  protected readonly style = computed(() => this.settings.style(this.tool()));
  private readonly nav = inject(SlideNavStore);
  /** ANN-025: the height of the preview line: the stroke as large as it is on screen; one px per point without a slide. */
  protected readonly previewPx = computed(() => this.current().widthPt * (this.nav.displayScale() * this.nav.view().zoom || 1));

  /** The click that ends a long press is not a pick. */
  protected pickColor(color: string, press: LongPressDirective): void {
    if (!press.consumeClick()) {
      void this.settings.setColor(this.tool(), color);
    }
  }

  protected openChooser(index: number): void {
    const color = this.colors()[index];
    if (color !== undefined) {
      void this.settings.setColor(this.tool(), color);
      this.editing.set(index);
    }
  }

  protected changeColor(index: number, color: string): void {
    void this.settings.setPaletteColor(this.tool(), index, color);
  }

  protected step(direction: 1 | -1): void {
    void this.settings.stepWidth(this.tool(), direction);
  }
}
