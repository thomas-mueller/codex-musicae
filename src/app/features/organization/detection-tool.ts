import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { AnchoredMenuDirective, PANEL_SIDE } from '../shell/anchored-menu.directive';
import { DetectionChoice } from './detection-choice';
import { DetectionParamsPopup } from './detection-params-popup';
import { POPUP_DETECTION_CHOICE, POPUP_DETECTION_PARAMS } from './detection-popups';
import { LongPressDirective } from '../../ui/long-press.directive';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/**
 * The one detection tool of organization mode. A short click offers the rerun choice, which also cancels a running
 * detection (DET-025, DET-038); a long press opens the parameters (DET-030). Either press deactivates the active tool and
 * drops a half-defined jump (ORG-044, ORG-045). With `panel` the popups open beside the
 * button; else, in the organization sheet, the choice opens above it and the popup host shows the parameters as a sheet.
 */
@Component({
  selector: 'app-detection-tool',
  imports: [AnchoredMenuDirective, ControlledToggleDirective, DetectionChoice, DetectionParamsPopup, LabelDirective, LongPressDirective, MatButtonToggle, MatIcon],
  template: `
    <span class="anchor">
      <mat-button-toggle
        appLongPress
        data-popup-trigger
        (longPress)="editParams()"
        appLabel="detection"
        [appPressed]="openId() !== null"
        disabledInteractive
        [disabled]="noDocument()"
        (appToggle)="choose()"
      >
        <mat-icon svgIcon="detection" />
      </mat-button-toggle>
      @if (openId(); as id) {
        @if (panel()) {
          <div class="side-panel" data-popup data-testid="detection-panel" [appAnchoredMenu]="panelSide" [attr.data-side]="side">
            @if (id === paramsId) {
              <app-detection-params-popup />
            } @else {
              <app-detection-choice />
            }
          </div>
        } @else if (id !== paramsId) {
          <!-- UIX-040: in the sheet the choice stands on its button; the parameters are a sheet of their own -->
          <div class="menu" data-popup appAnchoredMenu="above" data-testid="detection-menu">
            <app-detection-choice />
          </div>
        }
      }
    </span>
  `,
  styleUrls: ['../shell/tool-button.css', '../shell/menu.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetectionTool {
  readonly panel = input(false);
  private readonly ui = inject(UiStore);
  private readonly view = inject(OrgViewStore);
  protected readonly side = TUNABLES.layout.toolStripSide;
  protected readonly panelSide = PANEL_SIDE;
  protected readonly paramsId = POPUP_DETECTION_PARAMS;
  protected readonly noDocument = computed(() => !this.ui.hasDocument());
  protected readonly openId = computed(() => {
    const id = this.ui.popup()?.id;
    return id === POPUP_DETECTION_CHOICE || id === POPUP_DETECTION_PARAMS ? id : null;
  });

  protected choose(): void {
    this.ui.clearOrgTool();
    const doc = this.view.document();
    if (doc !== null && (doc.detectionFinished() || !doc.detectionComplete())) {
      this.ui.togglePopup(POPUP_DETECTION_CHOICE);
    }
  }

  /** The popup always opens with the values that produced the current page: a change not yet run is dropped. */
  protected editParams(): void {
    const doc = this.view.document();
    if (doc !== null) {
      this.ui.clearOrgTool();
      doc.paramsEdit.set(null);
      this.ui.openPopup(POPUP_DETECTION_PARAMS);
    }
  }
}
