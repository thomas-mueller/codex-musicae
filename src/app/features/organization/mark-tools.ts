import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { readableOn } from '../../core';
import type { MarkTool } from '../../core';
import { OrgViewStore } from '../../state/org-view.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import type { IconKey } from '../../ui/icons/icon-key';
import { nextMarkColor } from './mark-color';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { HintAnchorDirective } from '../../ui/hint-anchor/hint-anchor';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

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

/** The fill and foreground of an active mark tool button; null while the tool is no mark tool or there is no file. */
interface ToolFill {
  readonly background: string;
  readonly foreground: string;
}

/**
 * MRK-058: the look of the active mark tool: the color of the mark it adds next. A half-defined jump whose start is in
 * another file is stored there, so that file gives the color. Call in an injection context.
 */
export function activeToolFill(): () => ToolFill | null {
  const ui = inject(UiStore);
  const view = inject(OrgViewStore);
  const session = inject(SessionStore);
  return computed(() => {
    const tool = MARK_TOOL_ENTRIES.find((entry) => entry.tool === ui.orgTool())?.tool;
    const pending = ui.pendingJump();
    const holder = pending !== null && 'from' in pending ? session.sessionEntries().find((e) => e.id === ui.pendingTab())?.document : undefined;
    const marks = (holder ?? view.document())?.systemMarks();
    if (tool === undefined || marks === undefined) {
      return null;
    }
    const background = nextMarkColor(tool, marks);
    return { background, foreground: readableOn(background, TUNABLES.colors.onAccent, TUNABLES.colors.iconDefault) };
  });
}

/**
 * ORG-043, ORG-044, MRK-058: the bookmark, start, stop, jump and slide break tools. A press activates or deactivates a tool;
 * the active one is filled with the color of its next mark.
 */
@Component({
  selector: 'app-mark-tools',
  imports: [ControlledToggleDirective, HintAnchorDirective, LabelDirective, MatButtonToggle, MatIcon],
  template: `
    @for (entry of entries; track entry.tool) {
      <mat-button-toggle
        [attr.data-testid]="'tool-' + entry.tool"
        [style.--cm-toggled-bg]="ui.orgTool() === entry.tool ? fill()?.background : null"
        [style.--cm-toggled-fg]="ui.orgTool() === entry.tool ? fill()?.foreground : null"
        [appHintAnchor]="hintOf(entry.tool)"
        [appLabel]="entry.icon"
        [appPressed]="ui.orgTool() === entry.tool"
        disabledInteractive
        [disabled]="noDocument()"
        (appToggle)="choose(entry.tool)"
      >
        <mat-icon [class.cm-turned-icon]="entry.tool === 'jump'" [svgIcon]="entry.icon" />
      </mat-button-toggle>
    }
  `,
  styles: `:host { display: contents; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkTools {
  protected readonly ui = inject(UiStore);
  protected readonly entries = MARK_TOOL_ENTRIES;
  protected readonly fill = activeToolFill();
  protected readonly noDocument = computed(() => !this.ui.hasDocument());

  /** HNT-001: the first tool stands for the group; the jump and the break tool have a hint of their own. */
  protected hintOf(tool: MarkTool): string | null {
    return tool === 'bookmark' ? 'markTools' : tool === 'jump' ? 'markJump' : tool === 'break' ? 'markBreak' : null;
  }

  protected choose(tool: MarkTool): void {
    this.ui.closePopup();
    this.ui.toggleOrgTool(tool);
  }
}
