import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import type { RerunScope } from '../../core';
import { DetectionService } from '../../state/detection.service';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { Popover } from '../../ui/popover/popover';
import { DetectionParamsPopup } from './detection-params-popup';
import { POPUP_DETECTION_PARAMS } from './detection-popups';
import { LongPressDirective } from '../../ui/long-press.directive';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { HintAnchorDirective } from '../../ui/hint-anchor/hint-anchor';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';

const SCOPES = [
  { scope: 'page', icon: 'detectPage', testId: 'detect-page' },
  { scope: 'all', icon: 'detectAll', testId: 'detect-all' },
] as const;

/**
 * The two detection tools of organization mode, one for the current page and one for all pages (DET-039). A short click
 * detects; while a detection runs, a spinner circles the icon of the button of its scope, which cancels it (DET-038, DET-040). A long press on either
 * opens the parameters (DET-030). Either press deactivates the active tool and drops a half-defined jump (ORG-044,
 * ORG-045). A rerun of all pages that would replace hand edits asks first (ORG-041, `RerunConfirm`). With `panel` the
 * parameters open beside the pressed button; else the popup host shows them as a sheet.
 */
@Component({
  selector: 'app-detection-tool',
  imports: [ControlledToggleDirective, DetectionParamsPopup, HintAnchorDirective, LabelDirective, LongPressDirective, MatButtonToggle, MatIcon, MatProgressSpinner, Popover],
  template: `
    @for (entry of scopes; track entry.scope; let first = $first) {
      <span #anchor class="cm-anchor">
        <mat-button-toggle
          appLongPress
          data-popup-trigger
          [appHintAnchor]="first ? 'detectionTools' : null"
          [attr.data-testid]="entry.testId"
          (longPress)="editParams(anchor)"
          [appLabel]="view.detecting() === entry.scope ? 'detectCancel' : entry.icon"
          [appPressed]="false"
          disabledInteractive
          [disabled]="!enabled(entry.scope)"
          (appToggle)="press(entry.scope)"
        >
          <span class="face">
            <mat-icon [svgIcon]="entry.icon" />
            @if (view.detecting() === entry.scope) {
              <mat-progress-spinner class="cm-spinner" mode="indeterminate" aria-hidden="true" [diameter]="spinnerPx" />
            }
          </span>
        </mat-button-toggle>
      </span>
    }
    @if (panel()) {
      <!-- no backdrop: the page and its preview stay in use (DET-030, ORG-049) -->
      @if (paramsAnchor(); as origin) {
        <app-popover [origin]="origin" side="after" [backdrop]="false" [open]="paramsOpen()" testId="detection-panel">
          <ng-template><app-detection-params-popup /></ng-template>
        </app-popover>
      }
    }
  `,
  styles: `
    :host { display: contents; }
    .face { position: relative; display: inline-flex; }
    /* DET-040: the spinner circles the icon */
    mat-progress-spinner { position: absolute; top: 50%; left: 50%; translate: -50% -50%; pointer-events: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetectionTool {
  readonly panel = input(false);
  private readonly ui = inject(UiStore);
  protected readonly view = inject(OrgViewStore);
  protected readonly spinnerPx = TUNABLES.layout.detectSpinnerPx;
  private readonly detection = inject(DetectionService);
  protected readonly scopes = SCOPES;
  protected readonly paramsOpen = computed(() => this.ui.popup()?.id === POPUP_DETECTION_PARAMS);
  /** The button the long press was on; the parameters stay at it. */
  protected readonly paramsAnchor = signal<HTMLElement | null>(null);
  /** While a detection runs only its own button is active, to cancel it. */
  protected enabled(scope: RerunScope): boolean {
    const running = this.view.detecting();
    if (running !== null) {
      return running === scope;
    }
    return (this.view.document()?.detectionFinished() ?? false) && (scope === 'all' || this.view.currentPage() >= 0);
  }

  protected press(scope: RerunScope): void {
    this.ui.clearOrgTool();
    this.ui.closePopup();
    const doc = this.view.document();
    if (doc === null) {
      return;
    }
    if (this.view.detecting() === scope) {
      this.detection.cancel(doc);
      return;
    }
    const page = Math.max(0, this.view.currentPage());
    // ORG-041: only the rerun of all pages cannot be undone, so only it asks before replacing hand edits
    if (scope === 'all' && doc.detection.hasEditedPages()) {
      this.ui.pendingRerun.set({ tabId: doc.tabId, pageIndex: page });
    } else {
      this.detection.rerun(doc, scope, page);
    }
  }

  /** The popup always opens with the values that produced the current page: a change not yet run is dropped. */
  protected editParams(anchor: HTMLElement): void {
    const doc = this.view.document();
    if (doc !== null) {
      this.ui.clearOrgTool();
      doc.paramsEdit.set(null);
      this.paramsAnchor.set(anchor);
      this.ui.openPopup(POPUP_DETECTION_PARAMS);
    }
  }
}
