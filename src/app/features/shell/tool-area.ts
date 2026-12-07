import { ChangeDetectionStrategy, Component, computed, inject, input, type Signal } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { DetectionTool } from '../organization/detection-tool';
import { MarkList, POPUP_MARK_LIST } from '../organization/mark-list';
import { RefineTools } from '../organization/refine-tools';
import { activeToolFill, MARK_TOOL_ENTRIES, MarkTools } from '../organization/mark-tools';
import { AnnotationSettingsStore } from '../../state/annotation-settings.store';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { POPUP_ORG, UiStore } from '../../state/ui.store';
import { OrgViewStore } from '../../state/org-view.store';
import { DragScrollDirective } from '../../ui/drag-scroll.directive';
import { Popover } from '../../ui/popover/popover';
import { HistoryButtons } from './history-buttons';
import { IconKey } from '../../ui/icons/icon-key';
import { MatFabButton } from '@angular/material/button';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { MatDivider } from '@angular/material/divider';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { HintAnchorDirective } from '../../ui/hint-anchor/hint-anchor';
import { LabelDirective } from '../../ui/button/label.directive';
import { ToolFace } from './tool-face';
import { injectToolFill, ToolButton, ToolEntry } from './tool-button';

export const POPUP_TOOLS = 'tools';
const OTHER_SIDE = { left: 'right', right: 'left' } as const;

export const TOOL_ENTRIES: readonly ToolEntry[] = [
  { tool: 'highlighter', icon: 'highlighter' },
  { tool: 'pen', icon: 'pen' },
  { tool: 'stamp', icon: null },
  { tool: 'text', icon: 'textNote' },
  { tool: 'mover', icon: 'mover' },
  { tool: 'eraser', icon: 'eraser' },
];

/** The tools of annotation mode: ANN-055: the stamp tool as often as the setting says. */
export function injectAnnotationTools(): Signal<readonly ToolEntry[]> {
  const settings = inject(AnnotationSettingsStore);
  return computed(() =>
    TOOL_ENTRIES.flatMap((entry) =>
      entry.tool === 'stamp'
        ? Array.from({ length: settings.stampTools() }, (_, slot) => ({ ...entry, slot, numbered: settings.stampTools() > 1 }))
        : [entry],
    ),
  );
}

/**
 * Compact: one floating button. Expanded: vertical strip on the configured side; on the pages of organization mode a second
 * strip on the other side holds the drawing tools. A strip higher than the window slides. UIX-004, 005, 006, ANN-062, UIX-071
 */
@Component({
  selector: 'app-tool-area',
  imports: [ControlledToggleDirective, DetectionTool, HistoryButtons, HintAnchorDirective, LabelDirective, MarkList, MarkTools, MatButtonToggle, MatFabButton, MatDivider, MatIcon, MatProgressSpinner, Popover, RefineTools, ToolButton, ToolFace],
  templateUrl: './tool-area.html',
  styleUrl: './tool-area.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [DragScrollDirective],
  host: {
    '[attr.data-side]': 'side()',
    '[attr.data-tools]': 'drawingTools() ? "drawing" : "organization"',
    '[attr.data-variant]': 'compact() ? "fab" : "strip"',
  },
})
export class ToolArea {
  /** The strip of the drawing tools beside the pages. */
  readonly drawingStrip = input(false);
  protected readonly store = inject(UiStore);
  protected readonly view = inject(OrgViewStore);
  /** MRK-058: the floating button of the compact layout shows the active mark tool in its color. */
  protected readonly markFill = activeToolFill();
  /** UIX-053: and the active annotation tool in its color. */
  protected readonly toolFill = injectToolFill(() => this.store.tool());
  protected readonly markListId = POPUP_MARK_LIST;
  /** UIX-070: the floating button and the strip of the drawing tools are opposite the configured side. */
  protected readonly side = computed(() => (this.compact() || this.drawingStrip() ? OTHER_SIDE[TUNABLES.layout.toolStripSide] : TUNABLES.layout.toolStripSide));
  protected readonly fabSpinnerPx = TUNABLES.layout.fabSpinnerPx;
  private readonly settings = inject(ToolSettingsStore);
  protected readonly tools = injectAnnotationTools();
  /** ANN-036: with the stamp tool active the floating button shows the stamp. */
  protected readonly fabSymbol = computed(() => (this.store.tool() === 'stamp' ? this.settings.stamp() : null));
  protected readonly toolsId = POPUP_TOOLS;
  /** UIX-040: the sheet of the organization tools, also while the choice of its refine tool is open on it. */
  protected readonly orgSheetOpen = this.store.orgSheetOpen;
  protected readonly compact = computed(() => this.store.sizeClass() === 'compact');
  protected readonly annotation = computed(() => this.store.mode() === 'annotation');
  protected readonly drawingTools = computed(() => this.drawingStrip() || this.annotation());
  /** On the pages one floating button stands for all tools: it shows the active drawing tool as the one of annotation mode does. */
  protected readonly orgFabIcon = computed<IconKey>(() => {
    if (this.store.tool() !== null) {
      return this.fabIcon();
    }
    const tool = this.store.orgTool();
    if (tool === 'refine' || tool === 'delete') {
      return tool === 'refine' ? 'refineSystem' : 'deleteSystem';
    }
    return MARK_TOOL_ENTRIES.find((entry) => entry.tool === tool)?.icon ?? 'orgTools';
  });
  protected readonly fabIcon = computed<IconKey>(
    () => TOOL_ENTRIES.find((entry) => entry.tool === this.store.tool())?.icon ?? 'pen',
  );

  /** UIX-051: with a tool active the floating button only switches it off; the next tap opens its tools again. */
  protected pressOrgButton(): void {
    if (this.orgSheetOpen()) {
      this.store.closePopup();
    } else if (this.store.orgTool() !== null || this.store.tool() !== null) {
      this.store.clearOrgTool();
      this.store.setTool(null);
    } else {
      this.store.openPopup(POPUP_ORG);
    }
  }

  /** UIX-051: the same for the annotation tools. */
  protected pressToolButton(): void {
    if (this.store.popup()?.id !== POPUP_TOOLS && this.store.tool() !== null) {
      this.store.setTool(null);
    } else {
      this.store.togglePopup(POPUP_TOOLS);
    }
  }
}
