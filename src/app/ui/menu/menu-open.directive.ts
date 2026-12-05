import { afterRenderEffect, Directive, inject, input, output, untracked } from '@angular/core';
import { MatMenuTrigger } from '@angular/material/menu';

/**
 * Shows a `mat-menu` as state says and reports when the menu closed itself (a pick, Esc, a tap outside). The trigger sits
 * on an anchor of its own over the control (`.cm-menu-anchor`), so that the control's tap stays with the app, and no focus
 * goes back to it: a pedal must not press anything.
 */
@Directive({ selector: '[appMenuOpen]' })
export class MenuOpenDirective {
  readonly appMenuOpen = input.required<boolean>();
  readonly appMenuDismissed = output<void>();

  constructor() {
    const trigger = inject(MatMenuTrigger, { self: true });
    trigger.restoreFocus = false;
    afterRenderEffect(() => {
      const open = this.appMenuOpen();
      untracked(() => (open ? trigger.openMenu() : trigger.closeMenu()));
    });
    trigger.menuClosed.subscribe(() => {
      if (this.appMenuOpen()) {
        this.appMenuDismissed.emit();
      }
    });
  }
}
