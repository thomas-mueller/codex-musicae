import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { FileRef } from '../../ports/file-access';
import { PreferencesStore } from '../../state/preferences.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';

import { MenuOpenDirective } from '../../ui/menu/menu-open.directive';
import { POPUP_RECENT } from './open-file.directive';

/** The recent files, newest first, as the menu of the open-file button, whose anchor this is. FIL-008, FIL-026 */
@Component({
  selector: 'app-recent-files',
  imports: [MatIcon, MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger, MenuOpenDirective, TranslocoPipe],
  template: `
    <span
      class="cm-menu-anchor"
      aria-hidden="true"
      [matMenuTriggerFor]="menu"
      [appMenuOpen]="ui.popup()?.id === popupId"
      (appMenuDismissed)="ui.dismissPopup(popupId)"
    ></span>
    <mat-menu #menu="matMenu" [aria-label]="'a11y.recentFiles' | transloco">
      <ng-template matMenuContent>
        <div data-popup data-testid="recent-menu">
          @for (ref of preferences.recentFiles(); track ref.id) {
            <!-- the menu would close on the click: it stays open until the file is open (FIL-008) -->
            <button mat-menu-item data-testid="recent-file" (click)="$event.stopPropagation(); reopen(ref)">
              <span [textContent]="ref.name"></span>
              @if (session.repickIds().has(ref.id)) {
                <mat-icon svgIcon="error" />
              }
            </button>
          }
        </div>
      </ng-template>
    </mat-menu>
  `,
  styles: ':host { display: contents; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecentFiles {
  protected readonly preferences = inject(PreferencesStore);
  protected readonly session = inject(SessionStore);
  protected readonly ui = inject(UiStore);
  protected readonly popupId = POPUP_RECENT;

  /** FIL-008: success closes the menu; lost access keeps it open with the entry marked (next tap offers the picker). */
  protected async reopen(ref: FileRef): Promise<void> {
    if ((await this.session.reopenRecent(ref)) === 'opened') {
      this.ui.closePopup();
    }
  }
}
