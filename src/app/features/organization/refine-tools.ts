import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { UiStore } from '../../state/ui.store';
import type { OrgTool } from '../../state/ui.store';
import { AnchoredMenuDirective, PANEL_SIDE } from '../shell/anchored-menu.directive';
import { IconButton } from '../shell/icon-button';
import { LongPressDirective } from './long-press.directive';
import { RefineChoice } from './refine-choice';
import { POPUP_REFINE } from './refine-popups';

/**
 * The refine and delete tools of organization mode. A press activates or deactivates a tool; a long press on refine opens
 * its choice (ORG-035), beside the button with `panel`, else above it in the organization sheet (UIX-040).
 */
@Component({
  selector: 'app-refine-tools',
  imports: [AnchoredMenuDirective, IconButton, LongPressDirective, RefineChoice],
  template: `
    <span class="anchor">
      <button
        appIconButton
        appLongPress
        data-popup-trigger
        icon="refineSystem"
        labelKey="refineSystem"
        data-testid="tool-refine"
        [toggled]="ui.orgTool() === 'refine'"
        [disabled]="noDocument()"
        (pressed)="choose('refine')"
        (longPress)="editMode()"
      ></button>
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
    <button
      appIconButton
      icon="deleteSystem"
      labelKey="deleteSystem"
      data-testid="tool-delete"
      [toggled]="ui.orgTool() === 'delete'"
      [disabled]="noDocument()"
      (pressed)="choose('delete')"
    ></button>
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
