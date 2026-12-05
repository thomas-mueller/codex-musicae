import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { UiStore } from '../../state/ui.store';
import type { OrgTool } from '../../state/ui.store';
import { AnchoredMenuDirective, PANEL_SIDE } from '../shell/anchored-menu.directive';
import { LongPressDirective } from '../../ui/long-press.directive';
import { RefineChoice } from './refine-choice';
import { POPUP_REFINE } from './refine-popups';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/**
 * The refine and delete tools of organization mode. A press activates or deactivates a tool; a long press on refine opens
 * its choice (ORG-035), beside the button with `panel`, else above it in the organization sheet (UIX-040).
 */
@Component({
  selector: 'app-refine-tools',
  imports: [AnchoredMenuDirective, ControlledToggleDirective, LabelDirective, LongPressDirective, MatButtonToggle, MatIcon, RefineChoice],
  template: `
    <span class="anchor">
      <mat-button-toggle
        appLongPress
        data-popup-trigger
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
      @if (popupOpen()) {
        @if (panel()) {
          <div class="side-panel" data-popup data-testid="refine-panel" [appAnchoredMenu]="panelSide" [attr.data-side]="side">
            <app-refine-choice />
          </div>
        } @else {
          <div class="menu" data-popup appAnchoredMenu="above" data-testid="refine-menu">
            <app-refine-choice />
          </div>
        }
      }
    </span>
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
  styleUrls: ['../shell/tool-button.css', '../shell/menu.css'],
  styles: `:host { display: contents; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RefineTools {
  readonly panel = input(false);
  protected readonly ui = inject(UiStore);
  protected readonly side = TUNABLES.layout.toolStripSide;
  protected readonly panelSide = PANEL_SIDE;
  protected readonly noDocument = computed(() => !this.ui.hasDocument());
  protected readonly popupOpen = computed(() => this.ui.popup()?.id === POPUP_REFINE);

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
