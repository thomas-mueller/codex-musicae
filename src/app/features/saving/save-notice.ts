import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { FEATURE_FLAGS } from '../../ports/feature-flags';
import { FilePrompts } from '../../state/file-prompts';
import { SessionStore } from '../../state/session.store';
import { MatIcon } from '@angular/material/icon';
import { noticeStrip } from './notice-strip';
import { fileName } from './prompted-file';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatSnackBarAction, MatSnackBarActions, MatSnackBarLabel } from '@angular/material/snack-bar';
import { NoticeDirective } from '../../ui/notice/notice.directive';
import { LabelDirective } from '../../ui/button/label.directive';

/**
 * A file that cannot be written: a snackbar below the top bar. It lies over the page, so nothing moves, and blocks nothing.
 * FIL-022, FIL-057
 */
@Component({
  selector: 'app-save-notice',
  imports: [LabelDirective, MatButton, MatIcon, MatIconButton, MatSnackBarAction, MatSnackBarActions, MatSnackBarLabel, NoticeDirective, TranslocoPipe],
  template: `
    <ng-template [appNotice]="prompts.notice() !== null" [appNoticeClass]="strip() && 'cm-notice-' + strip()">
      @if (prompts.notice(); as tabId) {
        <div class="notice" role="status" data-testid="save-notice" [attr.aria-label]="'a11y.saveNotice' | transloco">
          <div matSnackBarLabel class="text">
            <mat-icon svgIcon="readOnly" />
            <span><strong [textContent]="name()"></strong> {{ 'save.notice.text' | transloco }}</span>
          </div>
          <div matSnackBarActions class="actions">
            <button matButton matSnackBarAction class="long" data-testid="notice-save-as" disabledInteractive [disabled]="!canSaveAs" (click)="saveAs(tabId)">{{ 'save.notice.saveAs' | transloco }}</button>
            <button matIconButton data-testid="notice-dismiss" appLabel="dismissNotice" (click)="prompts.dismissNotice(tabId)"><mat-icon svgIcon="cancel" /></button>
          </div>
        </div>
      }
    </ng-template>
  `,
  styleUrl: './notice.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SaveNotice {
  protected readonly prompts = inject(FilePrompts);
  private readonly session = inject(SessionStore);
  protected readonly canSaveAs = inject(FEATURE_FLAGS).saveCopy;
  protected readonly name = fileName(() => this.prompts.notice());
  protected readonly strip = noticeStrip();

  protected saveAs(tabId: string): void {
    if (!this.canSaveAs) {
      return;
    }
    void this.session.saveAsNewFile(tabId).then((outcome) => {
      if (outcome === 'saved' || outcome === 'copied') {
        this.prompts.dismissNotice(tabId);
      }
    });
  }
}
