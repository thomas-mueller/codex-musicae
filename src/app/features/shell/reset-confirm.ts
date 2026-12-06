import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { SettingsReset } from '../../state/settings-reset';
import { UiStore } from '../../state/ui.store';
import { MatDialogActions, MatDialogContent } from '@angular/material/dialog';
import { MatIconButton } from '@angular/material/button';
import { DialogDirective } from '../../ui/confirm-dialog/dialog.directive';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/** UIX-023: "Reset all settings" asks first. Cancelling, a tap outside and Escape change nothing. */
@Component({
  selector: 'app-reset-confirm',
  imports: [DialogDirective, LabelDirective, MatDialogActions, MatDialogContent, MatIcon, MatIconButton, TranslocoPipe],
  template: `
    <ng-template [appDialog]="ui.pendingReset()" [appDialogLabel]="'a11y.resetConfirm' | transloco" (appDialogOutside)="ui.cancelReset()">
      <div data-testid="reset-dialog">
        <mat-dialog-content><p class="question">{{ 'settings.reset.question' | transloco }}</p></mat-dialog-content>
        <mat-dialog-actions align="center">
          <button matIconButton data-testid="reset-cancel" appLabel="cancel" (click)="ui.cancelReset()"><mat-icon svgIcon="cancel" /></button>
          <button matIconButton data-testid="reset-confirm" appLabel="confirm" (click)="confirm()"><mat-icon svgIcon="confirm" /></button>
        </mat-dialog-actions>
      </div>
    </ng-template>
  `,
  styles: `
    .question { margin: 0; text-align: center; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetConfirm {
  protected readonly ui = inject(UiStore);
  private readonly reset = inject(SettingsReset);

  protected confirm(): void {
    void this.reset.resetAll();
    this.ui.cancelReset();
  }
}
