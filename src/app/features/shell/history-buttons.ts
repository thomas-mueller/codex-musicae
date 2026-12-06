import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ActiveHistory } from '../../state/active-history';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/**
 * Undo and redo of the current mode (ANN-016, UIX-033), on the history of the active document. The two buttons take part in
 * the layout of their parent, which is a tool group.
 */
@Component({
  selector: 'app-history-buttons',
  imports: [LabelDirective, MatIcon, MatIconButton],
  template: `
    <button matIconButton appLabel="undo" disabledInteractive [disabled]="!history.canUndo()" (click)="history.undo()"><mat-icon svgIcon="undo" /></button>
    <button matIconButton appLabel="redo" disabledInteractive [disabled]="!history.canRedo()" (click)="history.redo()"><mat-icon svgIcon="redo" /></button>
  `,
  styles: ':host { display: contents; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryButtons {
  protected readonly history = inject(ActiveHistory);
}
