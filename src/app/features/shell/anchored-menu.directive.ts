import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input, Renderer2 } from '@angular/core';

import { placeTooltip } from '../../core';
import type { TooltipSide } from '../../core';
import { screenEdges } from './screen-edges';

/**
 * A menu at its control: the parent element wraps the control and the menu, and the menu touches that parent on the
 * given side, centred on it and pushed sideways only as far as the screen needs; without room on that side it takes the
 * other. The menu is fixed to the window, so a container that clips its content does not cut it off. It is placed again
 * when the window or the menu changes its size. UIX-040
 */
@Directive({
  selector: '[appAnchoredMenu]',
  host: { '(window:resize)': 'place()' },
})
export class AnchoredMenuDirective {
  readonly appAnchoredMenu = input.required<TooltipSide>();
  private readonly menu = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.place();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => this.place());
        observer.observe(this.menu);
        destroyRef.onDestroy(() => observer.disconnect());
      }
    });
  }

  protected place(): void {
    const anchor = this.menu.parentElement;
    if (!anchor) {
      return;
    }
    const move = (left: number, top: number): void => {
      this.renderer.setStyle(this.menu, 'left', `${left}px`);
      this.renderer.setStyle(this.menu, 'top', `${top}px`);
    };
    move(0, 0); // measured where nothing narrows it
    const position = placeTooltip(anchor.getBoundingClientRect(), this.menu.getBoundingClientRect(), screenEdges(this.menu.ownerDocument, this.renderer), this.appAnchoredMenu(), 0);
    move(position.left, position.top);
    // An ancestor with a transform becomes the reference of a fixed element: correct by what it shifted.
    const placed = this.menu.getBoundingClientRect();
    move(2 * position.left - placed.left, 2 * position.top - placed.top);
  }
}
