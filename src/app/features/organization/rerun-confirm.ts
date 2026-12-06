import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { DetectionService } from '../../state/detection.service';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { MatDialogActions, MatDialogContent } from '@angular/material/dialog';
import { MatIconButton } from '@angular/material/button';
import { DialogDirective } from '../../ui/confirm-dialog/dialog.directive';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/** ORG-041: asks before a rerun of all pages replaces systems edited by hand. Cancelling, a tap outside and Escape change nothing. */
@Component({
  selector: 'app-rerun-confirm',
  imports: [DialogDirective, LabelDirective, MatDialogActions, MatDialogContent, MatIcon, MatIconButton, TranslocoPipe],
  template: `
    <ng-template [appDialog]="ui.pendingRerun() !== null" [appDialogLabel]="'a11y.rerunConfirm' | transloco" (appDialogOutside)="cancel()">
      <div data-testid="rerun-dialog">
        <mat-dialog-content><p class="question">{{ 'rerun.question' | transloco }}</p></mat-dialog-content>
        <mat-dialog-actions align="center">
          <button matIconButton data-testid="rerun-cancel" appLabel="cancel" (click)="cancel()"><mat-icon svgIcon="cancel" /></button>
          <button matIconButton data-testid="rerun-confirm" appLabel="confirm" (click)="confirm()"><mat-icon svgIcon="confirm" /></button>
        </mat-dialog-actions>
      </div>
    </ng-template>
  `,
  styles: `
    .question { margin: 0; text-align: center; }
  `,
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
