import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { IconButton } from '../shell/icon-button';

/**
 * The chip of the selected mark: a jump offers pass number, change target, user text and delete (MRK-045), every other mark
 * user text and delete (MRK-047, MRK-032).
 */
@Component({
  selector: 'app-selection-chip',
  imports: [IconButton],
  template: `
    @if (jump()) {
      <button appIconButton icon="pass" labelKey="pass" data-popup-trigger data-testid="chip-pass" (pressed)="openPass.emit()"></button>
      <button appIconButton icon="changeTarget" labelKey="changeTarget" data-testid="chip-change-target" (pressed)="changeTarget.emit()"></button>
    }
    <button appIconButton icon="markText" labelKey="markText" data-popup-trigger data-testid="chip-text" (pressed)="openText.emit()"></button>
    <button appIconButton icon="delete" labelKey="delete" data-testid="chip-delete" (pressed)="clear.emit()"></button>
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
