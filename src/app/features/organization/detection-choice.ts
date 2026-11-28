import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { RerunScope } from '../../core';
import { DetectionService } from '../../state/detection.service';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { IconButton } from '../shell/icon-button';

/** DET-025: what a short click on the detection tool offers: all pages, the current page, or nothing. Icons only. */
@Component({
  selector: 'app-detection-choice',
  imports: [IconButton, TranslocoPipe],
  template: `
    <div class="choice" role="group" data-testid="detection-choice" [attr.aria-label]="'a11y.detectionChoice' | transloco">
      <button appIconButton icon="rerunAll" labelKey="rerunAll" data-testid="detect-all" (pressed)="run('all')"></button>
      <button appIconButton icon="rerunPage" labelKey="rerunPage" data-testid="detect-page" [disabled]="noPage()" (pressed)="run('page')"></button>
      <button appIconButton icon="cancel" labelKey="cancel" data-testid="detect-cancel" (pressed)="ui.closePopup()"></button>
    </div>
  `,
  styles: '.choice { display: flex; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetectionChoice {
  protected readonly ui = inject(UiStore);
  private readonly view = inject(OrgViewStore);
  private readonly detection = inject(DetectionService);
  protected readonly noPage = computed(() => this.view.currentPage() < 0);

  protected run(scope: RerunScope): void {
    const doc = this.view.document();
    const page = Math.max(0, this.view.currentPage());
    this.ui.closePopup();
    if (doc !== null) {
      this.detection.rerun(doc, scope, page);
    }
  }
}
