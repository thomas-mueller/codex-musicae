import { ChangeDetectionStrategy, Component, output } from '@angular/core';

import { IconButton } from '../shell/icon-button';

/** ORG-020, MRK-032: the chip of the selected jump: pass number, change target, user text, delete. */
@Component({
  selector: 'app-selection-chip',
  imports: [IconButton],
  template: `
    <button appIconButton icon="pass" labelKey="pass" data-popup-trigger data-testid="chip-pass" (pressed)="openPass.emit()"></button>
    <button appIconButton icon="changeTarget" labelKey="changeTarget" data-testid="chip-change-target" (pressed)="changeTarget.emit()"></button>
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
  readonly clear = output<void>();
  readonly openPass = output<void>();
  readonly openText = output<void>();
  readonly changeTarget = output<void>();
}
