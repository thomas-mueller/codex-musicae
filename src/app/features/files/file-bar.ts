import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { translateSignal } from '@jsverse/transloco';

import { adjacentFile } from '../../core';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { AnchoredMenuDirective } from '../shell/anchored-menu.directive';
import { FileItem } from './file-item';
import { OpenFileDirective, POPUP_RECENT } from './open-file.directive';
import { RecentFiles } from './recent-files';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/** Open file, the entry of the current file and, unless the screen is narrow, previous and next file around it. FIL-054, FIL-024, FIL-025, FIL-027 */
@Component({
  selector: 'app-file-bar',
  imports: [AnchoredMenuDirective, FileItem, LabelDirective, MatIcon, MatIconButton, OpenFileDirective, RecentFiles],
  template: `
    <span class="anchor">
      <button matIconButton appOpenFile appLabel="openFile"><mat-icon svgIcon="openFile" /></button>
      @if (ui.popup()?.id === recentId) {
        <div class="menu" data-popup appAnchoredMenu="below" data-testid="recent-menu">
          <app-recent-files />
        </div>
      }
    </span>
    @if (!ui.narrow()) {
      <button matIconButton appLabel="previousFile" disabledInteractive [disabled]="previousId() === null" (click)="activate(previousId())"><mat-icon svgIcon="previousFile" /></button>
    }
    <div class="entry">
      @if (session.activeTab(); as tab) {
        <app-file-item [tab]="tab" [active]="true" [inBar]="true" [firstMarkerOnly]="ui.narrow()" [closable]="!ui.narrow()" />
      }
    </div>
    @if (!ui.narrow()) {
      <button matIconButton appLabel="nextFile" disabledInteractive [disabled]="nextId() === null" (click)="activate(nextId())"><mat-icon svgIcon="nextFile" /></button>
    }
  `,
  styleUrl: '../shell/menu.css',
  styles: `
    :host { display: flex; align-items: center; min-width: 0; }
    .entry { display: flex; flex: 1; align-self: stretch; min-width: 0; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-label]': 'label()' },
})
export class FileBar {
  protected readonly session = inject(SessionStore);
  protected readonly ui = inject(UiStore);
  protected readonly recentId = POPUP_RECENT;
  protected readonly label = translateSignal('a11y.fileBar');
  private readonly ids = computed(() => this.session.tabs().map((tab) => tab.id));
  protected readonly previousId = computed(() => adjacentFile(this.ids(), this.session.activeTabId(), -1));
  protected readonly nextId = computed(() => adjacentFile(this.ids(), this.session.activeTabId(), 1));

  protected activate(id: string | null): void {
    if (id !== null) {
      this.session.setActive(id);
    }
  }
}
