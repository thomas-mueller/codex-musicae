import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { UiStore } from '../../state/ui.store';
import { FileBar } from '../files/file-bar';
import { ModeSwitch } from '../toolbar/mode-switch';
import { HintAnchorDirective } from '../../ui/hint-anchor/hint-anchor';

/** File bar and mode switch with its menu (settings, help); narrow, the modes are in that menu too. UIX-025, 034, 036, 052 */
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
