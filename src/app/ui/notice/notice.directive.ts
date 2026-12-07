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
  /** The side with a strip of controls: the notice stands there, beside it, not in the middle of the window. */
  readonly appNoticeBeside = input<'left' | 'right' | null>(null);
  private ref: MatSnackBarRef<unknown> | null = null;
  private shownBeside: 'left' | 'right' | null = null;

  constructor() {
    const snackBar = inject(MatSnackBar);
    const template = inject<TemplateRef<unknown>>(TemplateRef);
    const viewContainerRef = inject(ViewContainerRef);
    afterRenderEffect(() => {
      const open = this.appNotice();
      const beside = this.appNoticeBeside();
      untracked(() => {
        if (!open || beside !== this.shownBeside) {
          this.close();
        }
        if (open && this.ref === null) {
          this.shownBeside = beside;
          this.ref = snackBar.openFromTemplate(template, {
            viewContainerRef,
            verticalPosition: 'top',
            horizontalPosition: beside ?? 'center',
            panelClass: beside === null ? ['cm-notice'] : ['cm-notice', `cm-notice-${beside}`],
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
