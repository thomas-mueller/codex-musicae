import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import type { MarkTool } from '../../core';
import { UiStore } from '../../state/ui.store';
import type { IconKey } from '../shell/icon';
import { IconButton } from '../shell/icon-button';

interface MarkToolEntry {
  readonly tool: MarkTool;
  /** Names the icon and the translation key of the button. */
  readonly icon: IconKey;
}

/** ORG-042: the mark tools, in the order of the tool strip. */
export const MARK_TOOL_ENTRIES: readonly MarkToolEntry[] = [
  { tool: 'bookmark', icon: 'bookmark' },
  { tool: 'start', icon: 'startMark' },
  { tool: 'stop', icon: 'stop' },
  { tool: 'jump', icon: 'jump' },
  { tool: 'break', icon: 'slideBreak' },
];

/** ORG-043, ORG-044: the bookmark, start, stop, jump and slide break tools. A press activates or deactivates a tool. */
@Component({
  selector: 'app-mark-tools',
  imports: [IconButton],
  template: `
    @for (entry of entries; track entry.tool) {
      <button
        appIconButton
        [icon]="entry.icon"
        [labelKey]="entry.icon"
        [attr.data-testid]="'tool-' + entry.tool"
        [toggled]="ui.orgTool() === entry.tool"
        [disabled]="noDocument()"
        (pressed)="choose(entry.tool)"
      ></button>
    }
  `,
  styleUrl: '../shell/tool-button.css',
  styles: `:host { display: contents; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkTools {
  protected readonly ui = inject(UiStore);
  protected readonly entries = MARK_TOOL_ENTRIES;
  protected readonly noDocument = computed(() => !this.ui.hasDocument());

  protected choose(tool: MarkTool): void {
    this.ui.closePopup();
    this.ui.toggleOrgTool(tool);
  }
}
