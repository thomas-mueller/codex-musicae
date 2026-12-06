import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { CrossFileService } from '../../state/cross-file.service';
import type { CrossFileNotice as Notice, CrossFileReason } from '../../state/cross-file.service';
import { FilePrompts } from '../../state/file-prompts';
import { MatIcon } from '@angular/material/icon';
import { noticeStrip } from './notice-strip';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatSnackBarAction, MatSnackBarActions, MatSnackBarLabel } from '@angular/material/snack-bar';
import { NoticeDirective } from '../../ui/notice/notice.directive';
import { LabelDirective } from '../../ui/button/label.directive';

const TEXT_KEYS: Readonly<Record<CrossFileReason, string>> = {
  'missing-file': 'crossFile.missingFile',
  ambiguous: 'crossFile.ambiguous',
  'no-access': 'crossFile.noAccess',
  'missing-system': 'crossFile.missingSystem',
};

/** Only for these reasons can opening a file help. */
const OPENABLE: readonly CrossFileReason[] = ['missing-file', 'no-access'];

/**
 * The warnings about referenced files, in the place of the save notice, which goes first. They block nothing.
 * FIL-043, FIL-044, MRK-015
 */
@Component({
  selector: 'app-cross-file-notice',
  imports: [LabelDirective, MatButton, MatIcon, MatIconButton, MatSnackBarAction, MatSnackBarActions, MatSnackBarLabel, NoticeDirective, TranslocoPipe],
  template: `
    <ng-template [appNotice]="notice() !== null" [appNoticeClass]="strip() && 'cm-notice-' + strip()">
      @if (notice(); as shown) {
        <div class="notice" role="status" data-testid="cross-file-notice" [attr.data-kind]="shown.kind" [attr.aria-label]="'a11y.crossFileNotice' | transloco">
          <div matSnackBarLabel class="text">
            <mat-icon svgIcon="jump" />
            @if (shown.kind === 'unresolved') {
              <span><strong [textContent]="shown.name"></strong> {{ textKey(shown.reason) | transloco }}</span>
            } @else {
              <span><strong [textContent]="shown.name"></strong> {{ 'crossFile.closed' | transloco: { referrers: shown.referrers.join(', ') } }}</span>
            }
          </div>
          <div matSnackBarActions class="actions">
            @if (shown.kind === 'unresolved') {
              @if (openable(shown.reason)) {
                <button matButton matSnackBarAction class="long" data-testid="cross-file-open" (click)="open(shown)">{{ 'crossFile.openFile' | transloco }}</button>
              }
            } @else {
              <button matButton matSnackBarAction class="long" data-testid="cross-file-silence" (click)="silence()">{{ 'crossFile.dontShowAgain' | transloco }}</button>
            }
            <button matIconButton data-testid="cross-file-dismiss" appLabel="dismissNotice" (click)="crossFile.dismiss(shown)"><mat-icon svgIcon="cancel" /></button>
          </div>
        </div>
      }
    </ng-template>
  `,
  styleUrl: './notice.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CrossFileNotice {
  protected readonly crossFile = inject(CrossFileService);
  private readonly prompts = inject(FilePrompts);
  protected readonly strip = noticeStrip();
  /** One notice at a time in this place. */
  protected readonly notice = computed(() => (this.prompts.notice() === null ? this.crossFile.notice() : null));

  protected textKey(reason: CrossFileReason): string {
    return TEXT_KEYS[reason];
  }

  protected openable(reason: CrossFileReason): boolean {
    return OPENABLE.includes(reason);
  }

  protected open(notice: Notice & { kind: 'unresolved' }): void {
    void this.crossFile.openMissing(notice);
  }

  protected silence(): void {
    void this.crossFile.silenceCloseWarning();
  }
}
