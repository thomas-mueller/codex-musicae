import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { SessionStore } from '../../state/session.store';
import { FileItem } from './file-item';
import { FileReorderDirective } from './file-reorder.directive';

/** The open files, one row each; a long press moves a row. FIL-023, FIL-053 */
@Component({
  selector: 'app-file-list',
  imports: [FileItem, FileReorderDirective, TranslocoPipe],
  template: `
    <div class="list" appFileReorder role="list" [attr.aria-label]="'a11y.fileList' | transloco">
      @for (tab of session.tabs(); track tab.id) {
        <app-file-item role="listitem" [tab]="tab" [active]="tab.id === session.activeTabId()" />
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; }
    /* a long file list scrolls here */
    .list { display: flex; flex-direction: column; align-items: stretch; min-height: 0; overflow-y: auto; }
    app-file-item {
      flex: none;
      overflow: hidden; /* the buttons' touch areas reach beyond the row and would bring a scroll bar */
      /* FIL-053: a long press moves the row; it must not select its name or open the browser's own menu */
      user-select: none;
      -webkit-touch-callout: none;
    }
    /* FIL-053: the row in hand lies above the others, which make room. */
    app-file-item.moving { position: relative; z-index: 1; background: var(--cm-bar-bg); box-shadow: 0 1px 4px rgb(0 0 0 / 0.3); }
    .list.reordering app-file-item:not(.moving) { transition: transform var(--cm-popup-duration) ease-out; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FileList {
  protected readonly session = inject(SessionStore);
}
