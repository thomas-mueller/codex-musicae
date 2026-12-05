import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { FileRef } from '../../ports/file-access';
import { PreferencesStore } from '../../state/preferences.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { MatIcon } from '@angular/material/icon';

/** The recent files, newest first, as the menu of the open-file button. FIL-008, FIL-026 */
@Component({
  selector: 'app-recent-files',
  imports: [MatIcon, TranslocoPipe],
  template: `
    <div class="list" role="list" [attr.aria-label]="'a11y.recentFiles' | transloco">
      @for (ref of preferences.recentFiles(); track ref.id) {
        <button type="button" class="row" role="listitem" (click)="reopen(ref)">
          <span [textContent]="ref.name"></span>
          @if (session.repickIds().has(ref.id)) {
            <mat-icon svgIcon="error" />
          }
        </button>
      }
    </div>
  `,
  styles: `
    .list { display: flex; flex-direction: column; align-items: stretch; min-width: var(--cm-touch-target); min-height: var(--cm-touch-target); }
    .row { display: flex; align-items: center; gap: var(--cm-file-entry-gap); min-height: var(--cm-touch-target); padding: 0 var(--cm-file-entry-gap); border: 0; background: transparent; color: inherit; font: inherit; text-align: start; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecentFiles {
  protected readonly preferences = inject(PreferencesStore);
  protected readonly session = inject(SessionStore);
  private readonly ui = inject(UiStore);

  /** FIL-008: success closes the menu; lost access keeps it open with the entry marked (next tap offers the picker). */
  protected async reopen(ref: FileRef): Promise<void> {
    if ((await this.session.reopenRecent(ref)) === 'opened') {
      this.ui.closePopup();
    }
  }
}
