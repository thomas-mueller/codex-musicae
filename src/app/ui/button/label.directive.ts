import { ChangeDetectorRef, computed, DestroyRef, Directive, effect, ElementRef, inject, input, untracked } from '@angular/core';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { MatTooltip } from '@angular/material/tooltip';
import { translateSignal } from '@jsverse/transloco';

import { LongPressDirective } from '../long-press.directive';
import { TooltipConflicts } from '../tooltip-conflicts';

/**
 * Names an icon-only control: `a11y.<key>` for screen readers and `tooltip.<key>` as its Material tooltip (GEN-010).
 * Its tooltip hides by itself when another layer opens over it (`TooltipConflicts`). It also keeps a click from acting where it must not: on a disabled control that stays focusable for its tooltip, and on
 * the click that ends a long press of the same control. UIX-022
 */
@Directive({
  selector: '[appLabel]',
  hostDirectives: [{ directive: MatTooltip, inputs: ['matTooltipTouchGestures'] }],
  // A toggle names the button inside it, not its host.
  host: { '[attr.aria-label]': 'toggle ? null : name()' },
})
export class LabelDirective {
  readonly appLabel = input.required<string>();

  protected readonly toggle = inject(MatButtonToggle, { optional: true, self: true });
  protected readonly name = translateSignal(computed(() => `a11y.${this.appLabel()}`));

  constructor() {
    const tooltip = inject(MatTooltip);
    const conflicts = inject(TooltipConflicts);
    conflicts.watch(tooltip);
    inject(DestroyRef).onDestroy(() => conflicts.release(tooltip));
    const changes = inject(ChangeDetectorRef);
    const text = translateSignal(computed(() => `tooltip.${this.appLabel()}`));
    effect(() => {
      const message = text();
      untracked(() => (tooltip.message = message));
    });
    effect(() => {
      const name = this.name();
      if (this.toggle) {
        this.toggle.ariaLabel = name;
        changes.markForCheck();
      }
    });
    const longPress = inject(LongPressDirective, { optional: true, self: true });
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // Capture phase: before the control's own listeners, and for a toggle before the button inside it.
    element.addEventListener(
      'click',
      (event) => {
        if (longPress?.consumeClick() || element.getAttribute('aria-disabled') === 'true') {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      { capture: true },
    );
  }
}
