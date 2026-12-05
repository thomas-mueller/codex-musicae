import { afterRenderEffect, DestroyRef, Directive, inject, input, TemplateRef, untracked, ViewContainerRef } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { MatSnackBarRef } from '@angular/material/snack-bar';

/**
 * Shows its template as a snackbar at the top while state says so, with no time limit. The library holds one snackbar at a
 * time. The content says itself that it is a status, so the library announces nothing besides.
 */
@Directive({ selector: 'ng-template[appNotice]' })
export class NoticeDirective {
  readonly appNotice = input.required<boolean>();
  /** A class of the theme besides the notice's own, such as the side to keep free. */
  readonly appNoticeClass = input<string | null>(null);
  private ref: MatSnackBarRef<unknown> | null = null;
  private shownClass: string | null = null;

  constructor() {
    const snackBar = inject(MatSnackBar);
    const template = inject<TemplateRef<unknown>>(TemplateRef);
    const viewContainerRef = inject(ViewContainerRef);
    afterRenderEffect(() => {
      const open = this.appNotice();
      const extra = this.appNoticeClass();
      untracked(() => {
        if (!open || extra !== this.shownClass) {
          this.close();
        }
        if (open && this.ref === null) {
          this.shownClass = extra;
          this.ref = snackBar.openFromTemplate(template, {
            viewContainerRef,
            verticalPosition: 'top',
            panelClass: extra === null ? ['cm-notice'] : ['cm-notice', extra],
            politeness: 'off',
          });
        }
      });
    });
    inject(DestroyRef).onDestroy(() => this.close());
  }

  private close(): void {
    this.ref?.dismiss();
    this.ref = null;
  }
}
