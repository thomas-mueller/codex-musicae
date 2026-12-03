import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject } from '@angular/core';

import type { Point } from '../../core';
import { CursorInput } from '../../input/cursor-input';

/**
 * The circle cursor: as large as the stroke on screen, in the tool color between a light and a dark ring. Moved
 * imperatively, outside change detection. ANN-026
 */
@Component({
  selector: 'app-stroke-cursor',
  template: '',
  styles: `
    :host {
      position: absolute;
      left: 0;
      top: 0;
      display: none;
      box-sizing: border-box;
      border: var(--cm-cursor-line) solid;
      border-radius: 50%;
      box-shadow: 0 0 0 var(--cm-cursor-line) var(--cm-cursor-ring-light), 0 0 0 calc(2 * var(--cm-cursor-line)) var(--cm-cursor-ring-dark);
      pointer-events: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StrokeCursor {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly cursor = inject(CursorInput);
  private position: Point | null = null;

  constructor() {
    effect(() => {
      const stroke = this.cursor.stroke();
      if (stroke?.shape.kind === 'circle') {
        const size = `${stroke.shape.diameterPx}px`;
        this.element.style.width = size;
        this.element.style.height = size;
        this.element.style.borderColor = stroke.color;
      }
      this.place();
    });
    inject(DestroyRef).onDestroy(
      this.cursor.attach({
        cursorAt: (client) => {
          this.position = client;
          this.place();
        },
      }),
    );
  }

  private place(): void {
    const parent = this.element.parentElement;
    if (this.position === null || parent === null || this.cursor.stroke()?.shape.kind !== 'circle') {
      this.element.style.display = 'none';
      return;
    }
    const { left, top } = parent.getBoundingClientRect();
    this.element.style.display = 'block';
    this.element.style.transform = `translate(${this.position.x - left}px, ${this.position.y - top}px) translate(-50%, -50%)`;
  }
}
