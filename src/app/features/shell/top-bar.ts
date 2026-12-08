import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { UiStore } from '../../state/ui.store';
import { FileBar } from '../files/file-bar';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { LabelDirective } from '../../ui/button/label.directive';

/** File bar and the button of the sidenav. UIX-034, UIX-077 */
@Component({
  selector: 'app-top-bar',
  imports: [FileBar, LabelDirective, MatIcon, MatIconButton],
  templateUrl: './top-bar.html',
  styleUrl: './bars.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopBar {
  protected readonly store = inject(UiStore);
}
