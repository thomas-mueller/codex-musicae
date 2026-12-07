import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';

import { AppFrame } from '../../ui/app-frame/app-frame';
import { SessionStore } from '../../state/session.store';
import { SidenavMemory } from '../../state/sidenav-memory';
import { UiStore } from '../../state/ui.store';
import { Sidenav } from '../../ui/sidenav/sidenav';
import { BottomBar } from './bottom-bar';
import { CanvasArea } from './canvas-area';
import { PopupHost } from './popup-host';
import { SidePanel } from './side-panel';
import { ResetConfirm } from './reset-confirm';
import { RerunConfirm } from '../organization/rerun-confirm';
import { CloseDialog } from '../saving/close-dialog';
import { OverwriteDialog } from '../saving/overwrite-dialog';
import { CrossFileNotice } from '../saving/cross-file-notice';
import { SaveNotice } from '../saving/save-notice';
import { HintHost } from '../hints/hint-host';
import { ToolArea } from './tool-area';
import { TopBar } from './top-bar';
import { ViewportObserverDirective } from './resize-observer.directive';

/** UIX-043: here the browser's menu stays, for copy and paste. */
const TEXT_FIELDS = 'textarea, input:not([type=range]):not([type=checkbox])';

/** The sidenav over the full height, and beside or under it the three-row frame: top bar, canvas, bottom bar; presentation shows the canvas only. UIX-001, UIX-008, UIX-068 */
@Component({
  selector: 'app-shell',
  imports: [AppFrame, BottomBar, CanvasArea, HintHost, PopupHost, ResetConfirm, RerunConfirm, CloseDialog, CrossFileNotice, OverwriteDialog, SaveNotice, Sidenav, SidePanel, ToolArea, TopBar],
  hostDirectives: [ViewportObserverDirective],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-mode]': 'store.mode()',
    '[attr.data-size-class]': 'store.sizeClass()',
    '(document:contextmenu)': 'onContextMenu($event)',
  },
})
export class AppShell {
  protected readonly store = inject(UiStore);
  private readonly session = inject(SessionStore);
  protected readonly presentation = computed(() => this.store.mode() === 'presentation');
  protected readonly drawingStrip = computed(() => this.store.mode() === 'organization' && this.store.sizeClass() !== 'compact');

  constructor() {
    inject(SidenavMemory); // UIX-068
    // Controls that need a document follow the active tab (FIL-007): the one place that mirrors it into UiStore.
    effect(() => this.store.hasDocument.set(this.session.activeTab()?.status === 'ready'));
    // ANN-013: the stroke state of the active tab (a tab switch or close ends the mirror).
    effect((onCleanup) => {
      const subscription = this.session.activeDocument()?.changes.subscribe(({ type }) => {
        if (type !== 'change') {
          this.store.strokeInProgress.set(type === 'strokeStart');
        }
      });
      onCleanup(() => {
        subscription?.unsubscribe();
        this.store.strokeInProgress.set(false);
      });
    });
  }

  /** UIX-043: a right click, the menu key and a long press open no browser menu outside text fields. */
  protected onContextMenu(event: Event): void {
    if (!(event.target instanceof Element && event.target.closest(TEXT_FIELDS) !== null)) {
      event.preventDefault();
    }
  }
}
