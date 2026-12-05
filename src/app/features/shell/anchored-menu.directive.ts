import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input, Renderer2 } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { placeMenu } from '../../core';
import type { MenuSide } from '../../core';
import { screenEdges } from './screen-edges';

/** The side a panel of the tool strip opens on: away from the strip's edge of the window. */
export const PANEL_SIDE: MenuSide = TUNABLES.layout.toolStripSide === 'left' ? 'right' : 'left';

/**
 * A menu at its control: the parent element wraps the control and the menu, and the menu touches that parent on the
 * given side, or the side with room for it. It ends inside the window; its style must let content that does not fit
 * scroll. The menu is fixed to the window, so a container that clips its content does not cut it off. It is placed again
 * when the window or the menu changes its size. UIX-040, UIX-041
 */
@Directive({
  selector: '[appAnchoredMenu]',
  host: { '(window:resize)': 'place()' },
})
export class AnchoredMenuDirective {
  readonly appAnchoredMenu = input.required<MenuSide>();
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
    const { width, height } = this.menu.getBoundingClientRect();
    // the height of the whole content, also while an earlier limit holds: removing it would lose the scroll position
    const content = this.menu.scrollHeight + this.menu.offsetHeight - this.menu.clientHeight;
    const size = { width, height: Math.max(height, content) };
    const position = placeMenu(anchor.getBoundingClientRect(), size, screenEdges(this.menu.ownerDocument, this.renderer), this.appAnchoredMenu());
    this.renderer.setStyle(this.menu, 'max-height', `${position.maxHeight}px`);
    move(position.left, position.top);
    // An ancestor with a transform becomes the reference of a fixed element: correct by what it shifted.
    const placed = this.menu.getBoundingClientRect();
    move(2 * position.left - placed.left, 2 * position.top - placed.top);
  }
}
