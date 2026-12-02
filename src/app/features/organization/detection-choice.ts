import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { RerunScope } from '../../core';
import { DetectionService } from '../../state/detection.service';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { IconButton } from '../shell/icon-button';

/**
 * DET-025, DET-038: what a short click on the detection tool offers: rerun the current page or all pages, or cancel the
 * running detection. Icons only. A rerun of all pages that would replace hand edits asks first (ORG-041, `RerunConfirm`).
 */
@Component({
  selector: 'app-detection-choice',
  imports: [IconButton, TranslocoPipe],
  template: `
    <div class="choice" role="group" data-testid="detection-choice" [attr.aria-label]="'a11y.detectionChoice' | transloco">
      <button appIconButton icon="rerunPage" labelKey="rerunPage" data-testid="detect-page" [disabled]="noPage() || !finished()" (pressed)="run('page')"></button>
      <button appIconButton icon="rerunAll" labelKey="rerunAll" data-testid="detect-all" [disabled]="!finished()" (pressed)="run('all')"></button>
      <button appIconButton icon="cancel" labelKey="cancel" data-testid="detect-cancel" [disabled]="!running()" (pressed)="cancel()"></button>
    </div>
  `,
  styles: '.choice { display: flex; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetectionChoice {
  private readonly ui = inject(UiStore);
  private readonly view = inject(OrgViewStore);
  private readonly detection = inject(DetectionService);
  protected readonly noPage = computed(() => this.view.currentPage() < 0);

  protected readonly finished = computed(() => this.view.document()?.detectionFinished() ?? false);
  protected readonly running = computed(() => !(this.view.document()?.detectionComplete() ?? true));

  protected cancel(): void {
    const doc = this.view.document();
    this.ui.closePopup();
    if (doc !== null) {
      this.detection.cancel(doc);
    }
  }

  protected run(scope: RerunScope): void {
    const doc = this.view.document();
    const page = Math.max(0, this.view.currentPage());
    this.ui.closePopup();
    if (doc === null) {
      return;
    }
    // ORG-041: only the rerun of all pages cannot be undone, so only it asks before replacing hand edits
    if (scope === 'all' && doc.detection.hasEditedPages()) {
      this.ui.pendingRerun.set({ tabId: doc.tabId, pageIndex: page });
    } else {
      this.detection.rerun(doc, scope, page);
    }
  }
}
