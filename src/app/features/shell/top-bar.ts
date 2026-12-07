import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { UiStore } from '../../state/ui.store';
import { FileBar } from '../files/file-bar';
import { ModeSwitch } from '../toolbar/mode-switch';
import { HintAnchorDirective } from '../../ui/hint-anchor/hint-anchor';

/** File bar, mode switch and the sidenav button; narrow, one menu holds the modes and the sidenav. UIX-034, 036, 076 */
@Component({
  selector: 'app-top-bar',
  imports: [FileBar, HintAnchorDirective, ModeSwitch],
  templateUrl: './top-bar.html',
  styleUrl: './bars.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopBar {
  protected readonly store = inject(UiStore);
}
