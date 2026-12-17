import { ChangeDetectionStrategy, Component, computed, inject, input, output, type Signal } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { readableOn } from '../../core';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { Tool, UiStore } from '../../state/ui.store';
import { StampPopup } from '../annotation/stamp-popup';
import { TextPopup } from '../annotation/text-popup';
import { ToolPopup } from '../annotation/tool-popup';
import { LongPressDirective } from '../../ui/long-press.directive';
import { Popover } from '../../ui/popover/popover';
import { IconKey } from '../../ui/icons/icon-key';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { HintAnchorDirective } from '../../ui/hint-anchor/hint-anchor';
import { LabelDirective } from '../../ui/button/label.directive';
import { ToolFace } from './tool-face';

export const POPUP_TOOL_SETTINGS = 'toolSettings';

export interface ToolEntry {
  readonly tool: Tool;
  /** Null: the button shows what the tool places (the stamp). */
  readonly icon: IconKey | null;
  /** ANN-055: which of the stamp tools, and whether there are several, which are then numbered. */
  readonly slot?: number;
  readonly numbered?: boolean;
}

/**
 * How a control of an active tool is filled: with the tool's color, its icon dark or light, whichever reads better. Null for
 * a tool without a color, whose control has the Material toggled look. UIX-048, UIX-053
 */
export function injectToolFill(tool: () => Tool | null): Signal<{ readonly background: string; readonly foreground: string } | null> {
  const settings = inject(ToolSettingsStore);
  return computed(() => {
    const active = tool();
    if (active === null || active === 'eraser' || active === 'mover') {
      return null;
    }
    const background = settings.colorOf(active); // ANN-056
    return { background, foreground: readableOn(background, TUNABLES.colors.iconDefault, TUNABLES.colors.onAccent) };
  });
}

/** The names of several stamp tools by slot; a single one is just "stamp". */
const NUMBERED_STAMPS = ['stamp1', 'stamp2', 'stamp3', 'stamp4', 'stamp5', 'stamp6', 'stamp7', 'stamp8'] as const;

/**
 * One tool button. Tap toggles the tool; a long press opens the settings of the pen, the highlighter (color, thickness) or
 * the text tool (size) or the stamp tool (stamps and size) beside the button when `panel`, else the popup host shows them as a sheet. The eraser and the mover have none. ANN-001, ANN-002
 */
@Component({
  selector: 'app-tool-button',
  imports: [ControlledToggleDirective, HintAnchorDirective, LabelDirective, LongPressDirective, MatButtonToggle, Popover, StampPopup, TextPopup, ToolFace, ToolPopup],
  templateUrl: './tool-button.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolButton {
  readonly entry = input.required<ToolEntry>();
  readonly panel = input(false);
  /** UIX-056: the side of the button the document is on, where the settings open. */
  readonly panelSide = input<'after' | 'before'>('after');
  /** A tap chose or switched off a tool: the sheet that holds the button closes (UIX-051). A long press is no pick. */
  readonly picked = output<void>();
  protected readonly store = inject(UiStore);
  private readonly settings = inject(ToolSettingsStore);
  protected readonly popupId = POPUP_TOOL_SETTINGS;
  protected readonly noDocument = computed(() => !this.store.hasDocument());
  /** ANN-036: the button of the stamp tool shows the stamp it places. */
  protected readonly symbol = computed(() => (this.entry().tool === 'stamp' ? this.settings.stampOf(this.entry().slot ?? 0) : null));
  protected readonly labelKey = computed(() => {
    const { tool, slot, numbered } = this.entry();
    return tool === 'stamp' && numbered ? NUMBERED_STAMPS[slot ?? 0]! : tool;
  });
  /** The tool when it has settings (pen, highlighter, text, stamp), else null. */
  protected readonly styled = computed<'pen' | 'highlighter' | 'text' | 'stamp' | null>(() => {
    const tool = this.entry().tool;
    return tool === 'eraser' || tool === 'mover' ? null : tool;
  });
  /** The menu of the text tool shows its palette above its row (ANN-057): the panel grows upward and the row stays. The stamp menu swaps its content in place. */
  protected readonly growsUp = computed(() => this.styled() === 'text');
  /** The toggled button of a tool with a color is filled with it. UIX-048, ANN-001 */
  protected readonly fill = injectToolFill(() => this.entry().tool);
  /** Of several stamp tools only the one in use is active. */
  protected readonly active = computed(
    () => this.store.tool() === this.entry().tool && (this.entry().tool !== 'stamp' || this.settings.stampSlot() === (this.entry().slot ?? 0)),
  );
  protected readonly settingsOpen = computed(() => this.store.popup()?.id === POPUP_TOOL_SETTINGS);

  /** A tap activates the tool, or switches it off if it is the active one; another stamp tool takes over. */
  protected onPress(): void {
    const switching = this.store.tool() === 'stamp' && !this.active();
    this.chooseSlot();
    if (!(switching && this.entry().tool === 'stamp')) {
      this.store.toggleTool(this.entry().tool);
    }
    this.picked.emit();
  }

  protected onLongPress(): void {
    if (this.styled() === null || this.noDocument()) {
      return;
    }
    this.chooseSlot();
    this.store.setTool(this.entry().tool);
    this.store.openPopup(POPUP_TOOL_SETTINGS);
  }

  private chooseSlot(): void {
    if (this.entry().tool === 'stamp' && !this.noDocument()) {
      this.settings.selectStampSlot(this.entry().slot ?? 0);
    }
  }
}
