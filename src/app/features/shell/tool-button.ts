import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { readableOn } from '../../core';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { Tool, UiStore } from '../../state/ui.store';
import { StampPopup } from '../annotation/stamp-popup';
import { TextPopup } from '../annotation/text-popup';
import { ToolPopup } from '../annotation/tool-popup';
import { LongPressDirective } from '../organization/long-press.directive';
import { IconKey } from './icon';
import { IconButton } from './icon-button';

export const POPUP_TOOL_SETTINGS = 'toolSettings';

export interface ToolEntry {
  readonly tool: Tool;
  /** Null: the button shows what the tool places (the stamp). */
  readonly icon: IconKey | null;
}

/**
 * One tool button. Tap toggles the tool; a long press opens the settings of the pen, the highlighter (color, thickness) or
 * the text tool (size) or the stamp tool (stamps and size) beside the button when `panel`, else the popup host shows them as a sheet. The eraser has none. ANN-001, ANN-002
 */
@Component({
  selector: 'app-tool-button',
  imports: [IconButton, LongPressDirective, StampPopup, TextPopup, ToolPopup],
  templateUrl: './tool-button.html',
  styleUrl: './tool-button.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolButton {
  readonly entry = input.required<ToolEntry>();
  readonly panel = input(false);
  protected readonly store = inject(UiStore);
  private readonly settings = inject(ToolSettingsStore);
  protected readonly side = TUNABLES.layout.toolStripSide;
  protected readonly noDocument = computed(() => !this.store.hasDocument());
  /** ANN-036: the button of the stamp tool shows the stamp it places. */
  protected readonly symbol = computed(() => (this.entry().tool === 'stamp' ? this.settings.stamp() : null));
  /** The tool when it has settings (pen, highlighter, text, stamp), else null. */
  protected readonly styled = computed<'pen' | 'highlighter' | 'text' | 'stamp' | null>(() => {
    const tool = this.entry().tool;
    return tool === 'eraser' ? null : tool;
  });
  /** The toggled pen, highlighter, text or stamp tool is filled with its color (icon dark or light, whichever reads better); the eraser keeps the accent. UIX-011, ANN-001 */
  protected readonly fill = computed(() => {
    const tool = this.styled();
    return tool === null ? null : this.settings.setting(tool === 'highlighter' ? tool : 'pen').color; // ANN-021
  });
  protected readonly onFill = computed(() => {
    const fill = this.fill();
    return fill === null ? null : readableOn(fill, TUNABLES.colors.iconDefault, TUNABLES.colors.onAccent);
  });
  protected readonly active = computed(() => this.store.tool() === this.entry().tool);
  protected readonly settingsOpen = computed(() => this.store.popup()?.id === POPUP_TOOL_SETTINGS);

  protected onLongPress(): void {
    if (this.styled() === null || this.noDocument()) {
      return;
    }
    this.store.setTool(this.entry().tool);
    this.store.openPopup(POPUP_TOOL_SETTINGS);
  }
}
