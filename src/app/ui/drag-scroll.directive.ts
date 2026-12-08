import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

import { TUNABLES } from '../../config/tunables';

/**
 * UIX-071: scrolls its element up and down while the mouse drags it; touch and wheel scroll it by themselves. A press that
 * has moved more than `T:gestures.tapMaxMovePx` is a drag: the click it ends with reaches no control. It listens by hand,
 * so that the moves of the mouse cause no change detection.
 */
@Directive({ selector: '[appDragScroll]' })
export class DragScrollDirective {
  private dragged = false;
  private end: (() => void) | null = null;

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    element.addEventListener('mousedown', (event) => this.press(element, event));
    // Capture phase: before the listeners of the control that was pressed. A click of the keyboard (detail 0) is none of a drag.
    element.addEventListener(
      'click',
      (event) => {
        if (this.dragged && event.detail !== 0) {
          event.preventDefault();
          event.stopPropagation();
        }
        this.dragged = false;
      },
      { capture: true },
    );
    inject(DestroyRef).onDestroy(() => this.end?.());
  }

  /** The drag is followed on the document: it goes on outside the element. */
  private press(element: HTMLElement, event: MouseEvent): void {
    this.end?.();
    this.dragged = false;
    if (event.button !== 0 || element.scrollHeight <= element.clientHeight) {
      return;
    }
    const from = { y: event.clientY, top: element.scrollTop };
    const page = element.ownerDocument;
    const move = (to: MouseEvent): void => {
      const moved = to.clientY - from.y;
      this.dragged ||= Math.abs(moved) > TUNABLES.gestures.tapMaxMovePx;
      if (this.dragged) {
        element.scrollTop = from.top - moved;
      }
    };
    this.end = () => {
      page.removeEventListener('mousemove', move);
      page.removeEventListener('mouseup', this.end!);
      this.end = null;
    };
    page.addEventListener('mousemove', move);
    page.addEventListener('mouseup', this.end);
  }
}
