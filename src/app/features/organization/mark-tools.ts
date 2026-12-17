import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { readableOn } from '../../core';
import type { MarkTool } from '../../core';
import { OrgViewStore } from '../../state/org-view.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import type { IconKey } from '../../ui/icons/icon-key';
import { nextMarkColor } from './mark-color';
import { MarkList, POPUP_MARK_LIST } from './mark-list';
import { injectMarkListEntries } from './mark-list-entries';
import { LongPressDirective } from '../../ui/long-press.directive';
import { Popover } from '../../ui/popover/popover';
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
 * the active one is filled with the color of its next mark. A long press shows the marks of its kind as the marks list does,
 * beside the button when `panel`, else the popup host shows them as a sheet; with no such mark it does nothing. MRK-064
 */
@Component({
  selector: 'app-mark-tools',
  imports: [ControlledToggleDirective, HintAnchorDirective, LabelDirective, LongPressDirective, MarkList, MatButtonToggle, MatIcon, Popover],
  template: `
    @for (entry of entries; track entry.tool) {
      <span #anchor class="cm-anchor">
      <mat-button-toggle
        appLongPress
        #press="appLongPress"
        (longPress)="onLongPress(entry.tool)"
        [attr.data-testid]="'tool-' + entry.tool"
        [style.--cm-toggled-bg]="ui.orgTool() === entry.tool ? fill()?.background : null"
        [style.--cm-toggled-fg]="ui.orgTool() === entry.tool ? fill()?.foreground : null"
        [appHintAnchor]="hintOf(entry.tool)"
        [appLabel]="entry.icon"
        [appPressed]="ui.orgTool() === entry.tool"
        disabledInteractive
        [disabled]="noDocument()"
        (appToggle)="choose(entry.tool, press)"
      >
        <mat-icon [class.cm-turned-icon]="entry.tool === 'jump'" [svgIcon]="entry.icon" />
      </mat-button-toggle>
      </span>
      @if (panel()) {
        <app-popover [origin]="anchor" [side]="panelSide()" [open]="listOf(entry.tool)" testId="mark-list-panel" (dismissed)="ui.dismissPopup(listId)">
          <ng-template>
            <app-mark-list panel [kind]="entry.tool" />
          </ng-template>
        </app-popover>
      }
    }
  `,
  styles: `:host { display: contents; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkTools {
  /** The strip: the marks list of a tool opens beside its button. */
  readonly panel = input(false);
  readonly panelSide = input<'after' | 'before'>('after');
  protected readonly ui = inject(UiStore);
  protected readonly entries = MARK_TOOL_ENTRIES;
  protected readonly listId = POPUP_MARK_LIST;
  private readonly listed = injectMarkListEntries().entries;
  protected readonly fill = activeToolFill();
  protected readonly noDocument = computed(() => !this.ui.hasDocument());

  /** HNT-001: the first tool stands for the group; the jump and the break tool have a hint of their own. */
  protected hintOf(tool: MarkTool): string | null {
    return tool === 'bookmark' ? 'markTools' : tool === 'jump' ? 'markJump' : tool === 'break' ? 'markBreak' : null;
  }

  /** The click that ends a long press is no pick. */
  protected choose(tool: MarkTool, press: LongPressDirective): void {
    if (press.consumeClick()) {
      return;
    }
    this.ui.closePopup();
    this.ui.toggleOrgTool(tool);
  }

  protected listOf(tool: MarkTool): boolean {
    const popup = this.ui.popup();
    return popup?.id === POPUP_MARK_LIST && popup.markKind === tool;
  }

  protected onLongPress(tool: MarkTool): void {
    if (this.listed().some((entry) => (entry.kind === 'incoming' ? 'jump' : entry.kind) === tool)) {
      this.ui.openPopup(POPUP_MARK_LIST, tool);
    }
  }
}
