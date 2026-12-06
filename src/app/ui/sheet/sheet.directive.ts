import { NoopScrollStrategy } from '@angular/cdk/overlay';
import { afterRenderEffect, DestroyRef, Directive, inject, input, output, TemplateRef, untracked, ViewContainerRef } from '@angular/core';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import type { MatBottomSheetRef } from '@angular/material/bottom-sheet';

/**
 * Shows its template as a bottom sheet while state says so, at the bottom edge, over what is there. The sheet focuses no
 * control and gives no focus back; Esc and Back are the app's. It reports a tap outside.
 */
@Directive({ selector: 'ng-template[appSheet]' })
export class SheetDirective {
  readonly appSheet = input.required<boolean>();
  /** False for a sheet beside which the page stays in use; the app then closes it itself. */
  readonly appSheetBackdrop = input(true);
  readonly appSheetDismissed = output<void>();
  private ref: MatBottomSheetRef | null = null;

  constructor() {
    const sheets = inject(MatBottomSheet);
    const template = inject<TemplateRef<unknown>>(TemplateRef);
    const viewContainerRef = inject(ViewContainerRef);
    afterRenderEffect(() => {
      const open = this.appSheet();
      untracked(() => {
        if (!open) {
          this.close();
        } else if (this.ref === null) {
          const ref = sheets.open(template, {
            viewContainerRef,
            panelClass: 'cm-sheet',
            autoFocus: 'dialog',
            restoreFocus: false,
            disableClose: true,
            hasBackdrop: this.appSheetBackdrop(),
            scrollStrategy: new NoopScrollStrategy(),
          });
          this.ref = ref;
          ref.backdropClick().subscribe(() => this.report());
          ref.afterDismissed().subscribe(() => {
            if (this.ref === ref) {
              this.ref = null;
              this.report();
            }
          });
        }
      });
    });
    inject(DestroyRef).onDestroy(() => this.close());
  }

  private close(): void {
    const ref = this.ref;
    this.ref = null;
    ref?.dismiss();
  }

  private report(): void {
    if (this.appSheet()) {
      this.appSheetDismissed.emit();
    }
  }
}
