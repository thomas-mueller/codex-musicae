import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { DetectionService } from '../../state/detection.service';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/** ORG-041: asks before a rerun of all pages replaces systems edited by hand. Cancelling, the scrim and Escape change nothing. */
@Component({
  selector: 'app-rerun-confirm',
  imports: [LabelDirective, MatIcon, MatIconButton, TranslocoPipe],
  template: `
    @if (ui.pendingRerun()) {
      <div class="scrim" data-testid="rerun-scrim" (click)="cancel()">
        <div class="dialog" role="alertdialog" data-testid="rerun-dialog" [attr.aria-label]="'a11y.rerunConfirm' | transloco" (click)="$event.stopPropagation()">
          <p class="question">{{ 'rerun.question' | transloco }}</p>
          <button matIconButton data-testid="rerun-cancel" appLabel="cancel" (click)="cancel()"><mat-icon svgIcon="cancel" /></button>
          <button matIconButton data-testid="rerun-confirm" appLabel="confirm" (click)="confirm()"><mat-icon svgIcon="confirm" /></button>
        </div>
      </div>
    }
  `,
  styleUrl: '../shell/dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RerunConfirm {
  protected readonly ui = inject(UiStore);
  private readonly view = inject(OrgViewStore);
  private readonly detection = inject(DetectionService);

  protected cancel(): void {
    this.ui.pendingRerun.set(null);
  }

  protected confirm(): void {
    const pending = this.ui.pendingRerun();
    const doc = this.view.document();
    this.cancel();
    if (pending !== null && doc?.tabId === pending.tabId) {
      this.detection.rerun(doc, 'all', pending.pageIndex);
    }
  }
}
