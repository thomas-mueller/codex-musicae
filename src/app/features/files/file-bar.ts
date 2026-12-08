import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, untracked } from '@angular/core';
import { translateSignal } from '@jsverse/transloco';

import { adjacentFile } from '../../core';
import { FilePrompts } from '../../state/file-prompts';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { Popover } from '../../ui/popover/popover';
import { FileItem, POPUP_FILES } from './file-item';
import { FileList } from './file-list';
import { OpenFileDirective } from './open-file.directive';
import { RecentFiles } from './recent-files';
import { MatIconButton } from '@angular/material/button';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { HintAnchorDirective } from '../../ui/hint-anchor/hint-anchor';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/** Open file (with the look of an active tool, UIX-070), the entry of the current file and, unless the screen is narrow, previous and next file around it. FIL-055, FIL-024, FIL-025, FIL-056 */
@Component({
  selector: 'app-file-bar',
  imports: [ControlledToggleDirective, FileItem, FileList, HintAnchorDirective, LabelDirective, MatButtonToggle, MatIcon, MatIconButton, OpenFileDirective, Popover, RecentFiles],
  template: `
    <span class="cm-anchor">
      <mat-button-toggle appOpenFile appLabel="openFile" appHintAnchor="openFile" [appPressed]="true"><mat-icon svgIcon="openFile" /></mat-button-toggle>
      <app-recent-files />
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
    <!-- FIL-056: the list lies below the top bar across its full width -->
    <app-popover [origin]="bar()" side="below" matchWidth [open]="listOpen()" testId="file-list" (dismissed)="ui.dismissPopup(listId)">
      <ng-template><app-file-list /></ng-template>
    </app-popover>
  `,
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
  protected readonly listId = POPUP_FILES;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly prompts = inject(FilePrompts);
  /** Not while a save question is asked, which it would cover; nor once the last file is closed. */
  protected readonly listOpen = computed(
    () => this.ui.popup()?.id === POPUP_FILES && this.session.tabs().length > 0 && this.prompts.current() === null,
  );
  protected readonly label = translateSignal('a11y.fileBar');
  private readonly ids = computed(() => this.session.tabs().map((tab) => tab.id));
  protected readonly previousId = computed(() => adjacentFile(this.ids(), this.session.activeTabId(), -1));
  protected readonly nextId = computed(() => adjacentFile(this.ids(), this.session.activeTabId(), 1));

  constructor() {
    // The list is gone with the last file, also as the open popup: the next file opened must not bring it back.
    effect(() => {
      if (this.session.tabs().length === 0) {
        untracked(() => this.ui.dismissPopup(POPUP_FILES));
      }
    });
  }

  /** The top bar, as wide as the screen. */
  protected bar(): HTMLElement {
    return this.element.closest<HTMLElement>('[data-area="top"]') ?? this.element;
  }

  protected activate(id: string | null): void {
    if (id !== null) {
      this.session.setActive(id);
    }
  }
}
