import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';


/**
 * The chip of the selected mark: a jump offers pass number, change target, user text and delete (MRK-045), every other mark
 * user text and delete (MRK-047, MRK-032).
 */
@Component({
  selector: 'app-selection-chip',
  imports: [LabelDirective, MatIcon, MatIconButton],
  template: `
    @if (jump()) {
      <button matIconButton data-popup-trigger data-testid="chip-pass" appLabel="pass" (click)="openPass.emit()"><mat-icon svgIcon="pass" /></button>
      <button matIconButton data-testid="chip-change-target" appLabel="changeTarget" (click)="changeTarget.emit()"><mat-icon svgIcon="changeTarget" /></button>
    }
    <button matIconButton data-popup-trigger data-testid="chip-text" appLabel="markText" (click)="openText.emit()"><mat-icon svgIcon="markText" /></button>
    <button matIconButton data-testid="chip-delete" appLabel="delete" (click)="clear.emit()"><mat-icon svgIcon="delete" /></button>
  `,
  styles: `
    :host { display: inline-flex; padding: var(--cm-chip-padding); border-radius: var(--cm-chip-radius); background: var(--cm-bar-bg); box-shadow: 0 1px 4px rgb(0 0 0 / 0.3); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-chip': '', 'data-testid': 'selection-chip' },
})
export class SelectionChip {
  readonly jump = input(false);
  readonly clear = output<void>();
  readonly openPass = output<void>();
  readonly openText = output<void>();
  readonly changeTarget = output<void>();
}
