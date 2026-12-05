import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { FEATURE_FLAGS } from '../../ports/feature-flags';
import { FilePrompts } from '../../state/file-prompts';
import { SessionStore } from '../../state/session.store';
import type { OverwriteReply } from '../../state/session.store';
import { fileName } from './prompted-file';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatDialogActions, MatDialogContent } from '@angular/material/dialog';
import { DialogDirective } from '../../ui/confirm-dialog/dialog.directive';

/**
 * The question before the first write of a file. Escape and Back mean Cancel (NavigationHandler); a tap outside does
 * nothing and no button takes the focus, so that neither a stray tap nor a pedal answers. FIL-033, FIL-036, FIL-038
 */
@Component({
  selector: 'app-overwrite-dialog',
  imports: [DialogDirective, MatButton, MatCheckbox, MatDialogActions, MatDialogContent, TranslocoPipe],
  template: `
    <ng-template [appDialog]="prompt() !== null" [appDialogLabel]="'a11y.overwriteDialog' | transloco">
      <div data-testid="overwrite-dialog">
        <mat-dialog-content>
          <p class="file" [textContent]="name()"></p>
          <p class="question">{{ 'save.overwrite.question' | transloco }}</p>
          <div class="choices">
            <mat-checkbox data-testid="silence-file" [checked]="silenceFile()" (change)="silenceFile.set($event.checked)">{{ 'save.overwrite.silenceFile' | transloco }}</mat-checkbox>
            <mat-checkbox data-testid="silence-all" [checked]="silenceAll()" (change)="silenceAll.set($event.checked)">{{ 'save.overwrite.silenceAll' | transloco }}</mat-checkbox>
          </div>
        </mat-dialog-content>
        <mat-dialog-actions class="answers" align="center">
          <button matButton="filled" data-testid="overwrite-yes" (click)="reply('overwrite')">{{ 'save.overwrite.overwrite' | transloco }}</button>
          <button matButton="outlined" data-testid="overwrite-save-as" disabledInteractive [disabled]="!canSaveAs" (click)="reply('saveAs')">{{ 'save.overwrite.saveAs' | transloco }}</button>
          <button matButton="outlined" data-testid="overwrite-cancel" (click)="reply('cancel')">{{ 'save.overwrite.cancel' | transloco }}</button>
        </mat-dialog-actions>
      </div>
    </ng-template>
  `,
  styleUrl: './save-dialogs.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverwriteDialog {
  private readonly prompts = inject(FilePrompts);
  private readonly session = inject(SessionStore);
  protected readonly canSaveAs = inject(FEATURE_FLAGS).saveCopy;
  protected readonly prompt = computed(() => {
    const current = this.prompts.current();
    return current?.kind === 'overwrite' ? current : null;
  });
  protected readonly name = fileName(() => this.prompt()?.tabId ?? null);
  private readonly about = computed(() => this.prompt()?.tabId ?? null);
  /** Unticked again for every file asked about. */
  protected readonly silenceFile = linkedSignal({ source: this.about, computation: () => false });
  protected readonly silenceAll = linkedSignal({ source: this.about, computation: () => false });

  protected reply(reply: OverwriteReply): void {
    const prompt = this.prompt();
    if (prompt === null || (reply === 'saveAs' && !this.canSaveAs)) {
      return;
    }
    void this.session.answerOverwrite(prompt, reply, this.silenceAll() ? 'all' : this.silenceFile() ? 'file' : null);
  }
}
