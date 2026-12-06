import { NoopScrollStrategy } from '@angular/cdk/overlay';
import { afterRenderEffect, DestroyRef, Directive, inject, input, output, TemplateRef, untracked, ViewContainerRef } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import type { MatDialogRef } from '@angular/material/dialog';

/**
 * Shows its template as a question dialog while state says so. No control takes the focus and none gets it back; Esc and
 * Back are the app's. A tap outside only reports: the dialog closes when the state does.
 */
@Directive({ selector: 'ng-template[appDialog]' })
export class DialogDirective {
  readonly appDialog = input.required<boolean>();
  /** The accessible name of the dialog. */
  readonly appDialogLabel = input.required<string>();
  readonly appDialogOutside = output<void>();
  private ref: MatDialogRef<unknown> | null = null;

  constructor() {
    const dialogs = inject(MatDialog);
    const template = inject<TemplateRef<unknown>>(TemplateRef);
    const viewContainerRef = inject(ViewContainerRef);
    afterRenderEffect(() => {
      const open = this.appDialog();
      untracked(() => {
        if (!open) {
          this.close();
        } else if (this.ref === null) {
          this.ref = dialogs.open(template, {
            viewContainerRef,
            role: 'alertdialog',
            ariaLabel: this.appDialogLabel(),
            autoFocus: 'dialog',
            restoreFocus: false,
            disableClose: true,
            scrollStrategy: new NoopScrollStrategy(),
          });
          this.ref.backdropClick().subscribe(() => this.appDialogOutside.emit());
        }
      });
    });
    inject(DestroyRef).onDestroy(() => this.close());
  }

  private close(): void {
    this.ref?.close();
    this.ref = null;
  }
}
