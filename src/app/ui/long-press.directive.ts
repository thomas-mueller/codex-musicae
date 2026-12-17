import { booleanAttribute, DestroyRef, Directive, inject, input, output } from '@angular/core';

import { TUNABLES } from '../../config/tunables';

/** `PointerEvent.button` of the right mouse button. */
const SECONDARY_BUTTON = 2;

/**
 * ORG-019: emits `longPress` after `T:layout.longPressMs` of holding still (moving more than `T:gestures.tapMaxMovePx`
 * cancels, as does a pointer cancel such as the start of a scroll, and leaving the element). The click that follows a long
 * press must be ignored by the host: it asks `consumeClick()`, which is true once per long press. `released` says that the
 * pointer has been lifted or is gone (NAV-029 repeats until then). UIX-022: a click of the secondary button (a right click) is the same at once;
 * `byRightClick` is false where holding repeats a step, which a single click cannot do.
 */
@Directive({
  selector: '[appLongPress]',
  exportAs: 'appLongPress',
  host: {
    '(pointerdown)': 'onDown($event)',
    '(pointermove)': 'onMove($event)',
    '(pointerup)': 'release()',
    '(pointercancel)': 'release()',
    '(pointerleave)': 'release()',
  },
})
export class LongPressDirective {
  readonly longPress = output<void>();
  readonly released = output<void>();
  readonly byRightClick = input(true, { transform: booleanAttribute });
  private timer: ReturnType<typeof setTimeout> | undefined;
  private fired = false;
  private startX = 0;
  private startY = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancel());
  }

  consumeClick(): boolean {
    const was = this.fired;
    this.fired = false;
    return was;
  }

  protected onDown(event: PointerEvent): void {
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.fired = false;
    this.cancel();
    if (event.button > 0) {
      // UIX-022: the primary button held, or the secondary button clicked, is the desktop equivalent of a long press
      if (event.button === SECONDARY_BUTTON && this.byRightClick()) {
        this.longPress.emit();
      }
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.fired = true;
      this.longPress.emit();
    }, TUNABLES.layout.longPressMs);
  }

  protected onMove(event: PointerEvent): void {
    if (Math.hypot(event.clientX - this.startX, event.clientY - this.startY) > TUNABLES.gestures.tapMaxMovePx) {
      this.cancel();
    }
  }

  protected release(): void {
    this.cancel();
    this.released.emit();
  }

  private cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
