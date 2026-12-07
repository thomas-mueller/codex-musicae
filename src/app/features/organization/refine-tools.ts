import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { UiStore } from '../../state/ui.store';
import type { OrgTool } from '../../state/ui.store';
import { LongPressDirective } from '../../ui/long-press.directive';
import { RefineChoice } from './refine-choice';
import { Popover } from '../../ui/popover/popover';
import { POPUP_REFINE } from '../../state/ui.store';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/**
 * The refine and delete tools of organization mode. A press activates or deactivates a tool; a long press on refine opens
 * its choice (ORG-035) as a popover, beside the button with `panel`, else above it in the organization sheet (UIX-040).
 */
@Component({
  selector: 'app-refine-tools',
  imports: [ControlledToggleDirective, LabelDirective, LongPressDirective, MatButtonToggle, MatIcon, Popover, RefineChoice],
  template: `
    <span #anchor class="cm-anchor">
      <mat-button-toggle
        appLongPress
        data-testid="tool-refine"
        (longPress)="editMode()"
        appLabel="refineSystem"
        [appPressed]="ui.orgTool() === 'refine'"
        disabledInteractive
        [disabled]="noDocument()"
        (appToggle)="choose('refine')"
      >
        <mat-icon svgIcon="refineSystem" />
      </mat-button-toggle>
    </span>
    <app-popover [origin]="anchor" [side]="panel() ? 'after' : 'above'" [open]="ui.popup()?.id === popupId" testId="refine-choice" (dismissed)="ui.dismissPopup(popupId)">
      <ng-template><app-refine-choice /></ng-template>
    </app-popover>
    <mat-button-toggle
      data-testid="tool-delete"
      appLabel="deleteSystem"
      [appPressed]="ui.orgTool() === 'delete'"
      disabledInteractive
      [disabled]="noDocument()"
      (appToggle)="choose('delete')"
    >
      <mat-icon svgIcon="deleteSystem" />
    </mat-button-toggle>
  `,
  styles: `:host { display: contents; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RefineTools {
  readonly panel = input(false);
  protected readonly ui = inject(UiStore);
  protected readonly popupId = POPUP_REFINE;
  protected readonly noDocument = computed(() => !this.ui.hasDocument());

  protected choose(tool: OrgTool): void {
    this.ui.closePopup();
    this.ui.toggleOrgTool(tool);
  }

  protected editMode(): void {
    if (this.ui.hasDocument()) {
      this.ui.setOrgTool('refine');
      this.ui.openPopup(POPUP_REFINE);
    }
  }
}
