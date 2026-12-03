import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { DetectionTool } from '../organization/detection-tool';
import { MarkList, POPUP_MARK_LIST } from '../organization/mark-list';
import { RefineTools } from '../organization/refine-tools';
import { activeToolFill, MARK_TOOL_ENTRIES, MarkTools } from '../organization/mark-tools';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { UiStore } from '../../state/ui.store';
import { OrgViewStore } from '../../state/org-view.store';
import { HistoryButtons } from './history-buttons';
import { IconKey } from './icon';
import { IconButton } from './icon-button';
import { ToolButton, ToolEntry } from './tool-button';

const POPUP_TOOLS = 'tools';
/** The tools in one column of the compact popup: one column of all would not fit a phone in landscape. */
const TOOLS_PER_COLUMN = 3;
/** The buttons of the organization strip: these and one per mark tool. */
const ORG_STRIP_BUTTONS = ['detection', 'refine', 'delete', 'markList', 'undo', 'redo'].length + MARK_TOOL_ENTRIES.length;
/** The top and the bottom bar take height from the strip. */
const BARS_BESIDE_STRIP = 2;
export const POPUP_ORG = 'org';

export const TOOL_ENTRIES: readonly ToolEntry[] = [
  { tool: 'pen', icon: 'pen' },
  { tool: 'highlighter', icon: 'highlighter' },
  { tool: 'eraser', icon: 'eraser' },
  { tool: 'text', icon: 'textNote' },
  { tool: 'stamp', icon: null },
];

/** Compact: one floating button. Expanded: vertical strip on the configured side. UIX-004, 005, 006 */
@Component({
  selector: 'app-tool-area',
  imports: [DetectionTool, HistoryButtons, IconButton, MarkList, MarkTools, RefineTools, ToolButton],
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
  protected readonly tools = TOOL_ENTRIES;
  protected readonly toolColumns = [TOOL_ENTRIES.slice(0, TOOLS_PER_COLUMN), TOOL_ENTRIES.slice(TOOLS_PER_COLUMN)];
  private readonly settings = inject(ToolSettingsStore);
  /** ANN-036: with the stamp tool active the floating button shows the stamp. */
  protected readonly fabSymbol = computed(() => (this.store.tool() === 'stamp' ? this.settings.stamp() : null));
  protected readonly toolsId = POPUP_TOOLS;
  protected readonly orgId = POPUP_ORG;
  protected readonly compact = computed(() => this.store.sizeClass() === 'compact');
  protected readonly annotation = computed(() => this.store.mode() === 'annotation');
  protected readonly noDocument = computed(() => !this.store.hasDocument());
  /** A window too short for one column of organization controls gets two. UIX-003 */
  protected readonly twoColumns = computed(
    () =>
      !this.compact() &&
      !this.annotation() &&
      this.store.viewport().height < ORG_STRIP_BUTTONS * TUNABLES.layout.minTouchTargetPx + BARS_BESIDE_STRIP * TUNABLES.layout.barHeightPx,
  );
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
}
