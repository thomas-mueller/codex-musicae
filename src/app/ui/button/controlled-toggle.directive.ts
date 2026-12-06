import { DestroyRef, Directive, effect, inject, input, output, untracked } from '@angular/core';
import { MatButtonToggle } from '@angular/material/button-toggle';

/**
 * A button toggle that shows what the app's state says: a click only reports, and the toggle stays as it was until the
 * state changes. Use it on a toggle outside a group or in a `multiple` group: a single-choice group is a radio group, whose
 * arrow keys would take the keys of a pedal.
 */
@Directive({ selector: 'mat-button-toggle[appPressed]' })
export class ControlledToggleDirective {
  readonly appPressed = input.required<boolean>();
  readonly appToggle = output<void>();

  constructor() {
    const toggle = inject(MatButtonToggle);
    effect(() => {
      const pressed = this.appPressed();
      untracked(() => (toggle.checked = pressed));
    });
    const subscription = toggle.change.subscribe(() => {
      this.appToggle.emit();
      toggle.checked = this.appPressed();
    });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }
}
