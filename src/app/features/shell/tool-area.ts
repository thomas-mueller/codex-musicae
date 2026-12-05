import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { POPUP_DETECTION_CHOICE } from '../organization/detection-popups';
import { DetectionTool } from '../organization/detection-tool';
import { POPUP_REFINE } from '../organization/refine-popups';
import { MarkList, POPUP_MARK_LIST } from '../organization/mark-list';
import { RefineTools } from '../organization/refine-tools';
import { activeToolFill, MARK_TOOL_ENTRIES, MarkTools } from '../organization/mark-tools';
import { AnnotationSettingsStore } from '../../state/annotation-settings.store';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { UiStore } from '../../state/ui.store';
import { OrgViewStore } from '../../state/org-view.store';
import { AnchoredMenuDirective, PANEL_SIDE } from './anchored-menu.directive';
import { HistoryButtons } from './history-buttons';
import { IconKey } from '../../ui/icons/icon-key';
import { MatFabButton } from '@angular/material/button';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { LabelDirective } from '../../ui/button/label.directive';
import { ToolFace } from './tool-face';
import { ToolButton, ToolEntry } from './tool-button';

const POPUP_TOOLS = 'tools';
/** The tools in one column of the compact popup: one column of all would not fit a phone in landscape. */
const TOOLS_PER_COLUMN = 3;
/** The buttons of the organization strip: these and one per mark tool. */
const ORG_STRIP_BUTTONS = ['detection', 'refine', 'delete', 'markList', 'undo', 'redo'].length + MARK_TOOL_ENTRIES.length;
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

/** Compact: one floating button. Expanded: vertical strip on the configured side. UIX-004, 005, 006 */
@Component({
  selector: 'app-tool-area',
  imports: [AnchoredMenuDirective, ControlledToggleDirective, DetectionTool, HistoryButtons, LabelDirective, MarkList, MarkTools, MatButtonToggle, MatFabButton, MatIcon, RefineTools, ToolButton, ToolFace],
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
  protected readonly toolFill = activeToolFill();
  protected readonly markListId = POPUP_MARK_LIST;
  protected readonly side = TUNABLES.layout.toolStripSide;
  protected readonly panelSide = PANEL_SIDE;
  private readonly settings = inject(ToolSettingsStore);
  private readonly annotationSettings = inject(AnnotationSettingsStore);
  /** ANN-055: the stamp tool as often as the setting says. */
  protected readonly tools = computed<readonly ToolEntry[]>(() =>
    TOOL_ENTRIES.flatMap((entry) =>
      entry.tool === 'stamp'
        ? Array.from({ length: this.annotationSettings.stampTools() }, (_, slot) => ({ ...entry, slot, numbered: this.annotationSettings.stampTools() > 1 }))
        : [entry],
    ),
  );
  protected readonly toolColumns = computed(() => {
    const tools = this.tools();
    return Array.from({ length: Math.ceil(tools.length / TOOLS_PER_COLUMN) }, (_, column) =>
      tools.slice(column * TOOLS_PER_COLUMN, (column + 1) * TOOLS_PER_COLUMN),
    );
  });
  /** ANN-036: with the stamp tool active the floating button shows the stamp. */
  protected readonly fabSymbol = computed(() => (this.store.tool() === 'stamp' ? this.settings.stamp() : null));
  protected readonly toolsId = POPUP_TOOLS;
  /** UIX-040: the sheet of the organization tools, also while a choice of one of its tools is open on it. */
  protected readonly orgSheetOpen = computed(() => [POPUP_ORG, POPUP_DETECTION_CHOICE, POPUP_REFINE].includes(this.store.popup()?.id ?? ''));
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

  protected toggleOrgSheet(): void {
    if (this.orgSheetOpen()) {
      this.store.closePopup();
    } else {
      this.store.openPopup(POPUP_ORG);
    }
  }
}
