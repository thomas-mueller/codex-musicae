import { CDK_DRAG_CONFIG, CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import type { CdkDragDrop } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { MatList, MatListItem } from '@angular/material/list';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { FileItem } from './file-item';

/**
 * The open files, one row each (FIL-023). A long press lets a row be dragged to another place (CDK drag and drop, FIL-053);
 * a move neither changes the current file nor closes the list. Escape, Back and a touch the system takes away mark the move
 * as cancelled: the row stays in hand until the release, which then changes nothing. A row has no drag handle, because a
 * swipe could not scroll the list from a handle.
 */
@Component({
  selector: 'app-file-list',
  imports: [CdkDrag, CdkDropList, FileItem, MatList, MatListItem, TranslocoPipe],
  providers: [{ provide: CDK_DRAG_CONFIG, useValue: { dragStartThreshold: TUNABLES.gestures.tapMaxMovePx } }],
  template: `
    <mat-list class="list" role="list" cdkDropList [attr.aria-label]="'a11y.fileList' | transloco" (cdkDropListDropped)="drop($event)">
      @for (tab of session.tabs(); track tab.id) {
        <mat-list-item
          class="row"
          role="listitem"
          cdkDrag
          cdkDragLockAxis="y"
          cdkDragBoundary=".list"
          [cdkDragData]="tab.id"
          [cdkDragStartDelay]="startDelayMs"
          (cdkDragStarted)="take()"
          (cdkDragReleased)="release()"
          (touchcancel)="cancel()"
        >
          <app-file-item [tab]="tab" [active]="tab.id === session.activeTabId()" />
        </mat-list-item>
      }
    </mat-list>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; }
    /* a long file list scrolls here */
    .list { min-height: 0; overflow-y: auto; }
    .row {
      overflow: hidden; /* the buttons' touch areas reach beyond the row and would bring a scroll bar */
      /* FIL-053: a long press moves the row; it must not select its name or open the browser's own menu */
      user-select: none;
      -webkit-touch-callout: none;
    }
    /* FIL-053: the row in hand lies above the others, which make room where it would be dropped. */
    .row.cdk-drag-preview { background: var(--mat-sys-surface-container-high); box-shadow: var(--mat-sys-level2); }
    .row.cdk-drag-placeholder { visibility: hidden; }
    .row.cdk-drag-animating,
    .list.cdk-drop-list-dragging .row { transition: transform var(--cm-reorder-duration) ease-out; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FileList {
  protected readonly session = inject(SessionStore);
  private readonly ui = inject(UiStore);
  protected readonly startDelayMs = TUNABLES.layout.longPressMs;
  private cancelled = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.release());
  }

  protected take(): void {
    this.cancelled = false;
    this.ui.cancelFileMove = () => this.cancel();
  }

  protected cancel(): void {
    this.cancelled = true;
    this.release(); // the next Escape or Back closes the list
  }

  protected release(): void {
    this.ui.cancelFileMove = null;
  }

  /** The drop follows the release. */
  protected drop(event: CdkDragDrop<unknown, unknown, string>): void {
    if (!this.cancelled && event.currentIndex !== event.previousIndex) {
      this.session.moveTab(event.item.data, event.currentIndex);
    }
  }
}
