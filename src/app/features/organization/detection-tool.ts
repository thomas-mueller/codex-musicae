import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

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

const SCOPES = [
  { scope: 'page', icon: 'detectPage', testId: 'detect-page' },
  { scope: 'all', icon: 'detectAll', testId: 'detect-all' },
] as const;

/**
 * The two detection tools of organization mode, one for the current page and one for all pages (DET-039). A short click
 * detects; while a detection runs, the button of its scope is crossed out and cancels it (DET-038). A long press on either
 * opens the parameters (DET-030). Either press deactivates the active tool and drops a half-defined jump (ORG-044,
 * ORG-045). A rerun of all pages that would replace hand edits asks first (ORG-041, `RerunConfirm`). With `panel` the
 * parameters open beside the pressed button; else the popup host shows them as a sheet.
 */
@Component({
  selector: 'app-detection-tool',
  imports: [ControlledToggleDirective, DetectionParamsPopup, HintAnchorDirective, LabelDirective, LongPressDirective, MatButtonToggle, MatIcon, Popover],
  template: `
    @for (entry of scopes; track entry.scope; let first = $first) {
      <span #anchor class="cm-anchor">
        <mat-button-toggle
          appLongPress
          data-popup-trigger
          [appHintAnchor]="first ? 'detectionTools' : null"
          [attr.data-testid]="entry.testId"
          (longPress)="editParams(anchor)"
          [appLabel]="running() === entry.scope ? 'detectCancel' : entry.icon"
          [appPressed]="false"
          disabledInteractive
          [disabled]="!enabled(entry.scope)"
          (appToggle)="press(entry.scope)"
        >
          <span class="face" [class.crossed]="running() === entry.scope"><mat-icon [svgIcon]="entry.icon" /></span>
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
    /* DET-039: the line that crosses out the icon of a running detection */
    .crossed::after {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: calc(50% - 1px);
      border-left: 2px solid currentColor;
      transform: rotate(-45deg);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetectionTool {
  readonly panel = input(false);
  private readonly ui = inject(UiStore);
  private readonly view = inject(OrgViewStore);
  private readonly detection = inject(DetectionService);
  protected readonly scopes = SCOPES;
  protected readonly paramsOpen = computed(() => this.ui.popup()?.id === POPUP_DETECTION_PARAMS);
  /** The button the long press was on; the parameters stay at it. */
  protected readonly paramsAnchor = signal<HTMLElement | null>(null);
  /** The scope of the detection that is running, or null. A first detection is one of all pages. */
  protected readonly running = computed<RerunScope | null>(() => {
    const doc = this.view.document();
    if (doc === null || doc.detectionComplete()) {
      return null;
    }
    return (doc.candidate()?.target ?? null) === null ? 'all' : 'page';
  });

  /** While a detection runs only its own button is active, to cancel it. */
  protected enabled(scope: RerunScope): boolean {
    const running = this.running();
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
    if (this.running() === scope) {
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
