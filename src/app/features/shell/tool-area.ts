import { ChangeDetectionStrategy, Component, computed, inject, type Signal } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { DetectionTool } from '../organization/detection-tool';
import { POPUP_REFINE } from '../organization/refine-popups';
import { MarkList, POPUP_MARK_LIST } from '../organization/mark-list';
import { RefineTools } from '../organization/refine-tools';
import { activeToolFill, MARK_TOOL_ENTRIES, MarkTools } from '../organization/mark-tools';
import { AnnotationSettingsStore } from '../../state/annotation-settings.store';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { UiStore } from '../../state/ui.store';
import { OrgViewStore } from '../../state/org-view.store';
import { Popover } from '../../ui/popover/popover';
import { HistoryButtons } from './history-buttons';
import { IconKey } from '../../ui/icons/icon-key';
import { MatFabButton } from '@angular/material/button';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { MatDivider } from '@angular/material/divider';
import { MatIcon } from '@angular/material/icon';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { LabelDirective } from '../../ui/button/label.directive';
import { ToolFace } from './tool-face';
import { injectToolFill, ToolButton, ToolEntry } from './tool-button';

export const POPUP_TOOLS = 'tools';
/** The buttons of the organization strip: these and one per mark tool. */
const ORG_STRIP_BUTTONS = ['detectPage', 'detectAll', 'refine', 'delete', 'markList', 'undo', 'redo'].length + MARK_TOOL_ENTRIES.length;
/** The top and the bottom bar take height from the strip. */
const BARS_BESIDE_STRIP = 2;
/** Undo and redo. */
const HISTORY_BUTTONS = 2;
export const POPUP_ORG = 'org';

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

/** Compact: one floating button. Expanded: vertical strip on the configured side. UIX-004, 005, 006 */
@Component({
  selector: 'app-tool-area',
  imports: [ControlledToggleDirective, DetectionTool, HistoryButtons, LabelDirective, MarkList, MarkTools, MatButtonToggle, MatFabButton, MatDivider, MatIcon, Popover, RefineTools, ToolButton, ToolFace],
  templateUrl: './tool-area.html',
  styleUrl: './tool-area.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-side]': 'side',
    '[attr.data-variant]': 'compact() ? "fab" : "strip"',
    '[attr.data-columns]': 'twoColumns() ? "two" : null',
  },
})
export class ToolArea {
  protected readonly store = inject(UiStore);
  protected readonly view = inject(OrgViewStore);
  /** MRK-058: the floating button of the compact layout shows the active mark tool in its color. */
  protected readonly markFill = activeToolFill();
  /** UIX-053: and the active annotation tool in its color. */
  protected readonly toolFill = injectToolFill(() => this.store.tool());
  protected readonly markListId = POPUP_MARK_LIST;
  protected readonly side = TUNABLES.layout.toolStripSide;
  private readonly settings = inject(ToolSettingsStore);
  protected readonly tools = injectAnnotationTools();
  /** ANN-036: with the stamp tool active the floating button shows the stamp. */
  protected readonly fabSymbol = computed(() => (this.store.tool() === 'stamp' ? this.settings.stamp() : null));
  protected readonly toolsId = POPUP_TOOLS;
  /** UIX-040: the sheet of the organization tools, also while the choice of its refine tool is open on it. */
  protected readonly orgSheetOpen = computed(() => [POPUP_ORG, POPUP_REFINE].includes(this.store.popup()?.id ?? ''));
  protected readonly compact = computed(() => this.store.sizeClass() === 'compact');
  protected readonly annotation = computed(() => this.store.mode() === 'annotation');
  protected readonly noDocument = computed(() => !this.store.hasDocument());
  /** A window too short for one column of controls gets two. UIX-003, ANN-053 */
  protected readonly twoColumns = computed(() => {
    const buttons = this.annotation() ? this.tools().length + HISTORY_BUTTONS : ORG_STRIP_BUTTONS;
    return !this.compact() && this.store.viewport().height < buttons * TUNABLES.layout.minTouchTargetPx + BARS_BESIDE_STRIP * TUNABLES.layout.barHeightPx;
  });
  protected readonly orgFabIcon = computed<IconKey>(() => {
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
    } else if (this.store.orgTool() !== null) {
      this.store.clearOrgTool();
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
