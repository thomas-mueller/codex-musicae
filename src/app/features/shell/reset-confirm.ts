import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { SettingsReset } from '../../state/settings-reset';
import { UiStore } from '../../state/ui.store';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/** UIX-023: "Reset all settings" asks first. Cancelling, the scrim and Escape change nothing. */
@Component({
  selector: 'app-reset-confirm',
  imports: [LabelDirective, MatIcon, MatIconButton, TranslocoPipe],
  template: `
    @if (ui.pendingReset()) {
      <div class="scrim" data-testid="reset-scrim" (click)="ui.cancelReset()">
        <div class="dialog" role="alertdialog" data-testid="reset-dialog" [attr.aria-label]="'a11y.resetConfirm' | transloco" (click)="$event.stopPropagation()">
          <p class="question">{{ 'settings.reset.question' | transloco }}</p>
          <button matIconButton data-testid="reset-cancel" appLabel="cancel" (click)="ui.cancelReset()"><mat-icon svgIcon="cancel" /></button>
          <button matIconButton data-testid="reset-confirm" appLabel="confirm" (click)="confirm()"><mat-icon svgIcon="confirm" /></button>
        </div>
      </div>
    }
  `,
  styleUrl: './dialog.css',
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
