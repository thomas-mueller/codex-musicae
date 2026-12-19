import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject } from '@angular/core';

import type { Point } from '../../core';
import { CursorInput } from '../../input/cursor-input';
import { StampGlyph } from '../annotation/stamp-glyph';
import { MatIcon } from '@angular/material/icon';

/**
 * The cursor of a drawing tool, moved imperatively, outside change detection. For the highlighter a circle as large as the
 * stroke on screen, in the tool color between a light and a dark ring. For the pen a pencil whose tip is the pointer, on a
 * filled dot as large as the stroke. For the stamp the selected symbol. ANN-046, ANN-036
 */
@Component({
  selector: 'app-stroke-cursor',
  imports: [MatIcon, StampGlyph],
  template: `
    <mat-icon svgIcon="penCursor" />
    @if (stamp(); as stamp) {
      <app-stamp-glyph [symbol]="stamp.symbol" [emPx]="stamp.emPx" />
    }
  `,
  styles: `
    :host {
      position: absolute;
      left: 0;
      top: 0;
      z-index: 6; /* ANN-046: in front of every layer of the pages and of the touch preview (z-index up to 5) */
      display: none;
      box-sizing: border-box;
      border: var(--cm-cursor-line) solid;
      border-radius: 50%;
      box-shadow: 0 0 0 var(--cm-cursor-line) var(--cm-cursor-ring-light), 0 0 0 calc(2 * var(--cm-cursor-line)) var(--cm-cursor-ring-dark);
      pointer-events: none;
    }
    mat-icon { display: none; }
    /* ANN-036: the stamp itself, as large as it will be placed, its middle on the pointer; the host is a point there. */
    :host(.stamp) { display: flex; align-items: center; justify-content: center; width: 0; height: 0; border-width: 0; box-shadow: none; }
    app-stamp-glyph { flex: none; }
    :host(.pencil) { border-width: 0; background: currentcolor; box-shadow: 0 0 0 var(--cm-cursor-line) var(--cm-cursor-ring-light); }
    /* The tip of the glyph is an eighth from its left and from its bottom edge; it sits on the middle of the dot. */
    :host(.pencil) mat-icon {
      display: inline-flex;
      position: absolute;
      left: calc(50% - var(--cm-icon-size) / 8);
      bottom: calc(50% - var(--cm-icon-size) / 8);
      filter: drop-shadow(0 0 1px var(--cm-cursor-ring-light)) drop-shadow(0 0 1px var(--cm-cursor-ring-dark));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StrokeCursor {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly cursor = inject(CursorInput);
  private position: Point | null = null;
  protected readonly stamp = computed(() => {
    const shape = this.cursor.stroke()?.shape;
    return shape?.kind === 'stamp' ? shape : null;
  });

  constructor() {
    effect(() => {
      const stroke = this.cursor.stroke();
      if (stroke !== null && stroke.shape.kind !== 'crosshair') {
        const { shape } = stroke;
        this.element.classList.toggle('pencil', shape.kind === 'pencil');
        this.element.classList.toggle('stamp', shape.kind === 'stamp');
        const size = shape.kind === 'stamp' ? '' : `${shape.diameterPx}px`;
        this.element.style.width = size;
        this.element.style.height = size;
        this.element.style.color = stroke.color; // the outline of the circle, or the dot and the pencil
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
    const kind = this.cursor.stroke()?.shape.kind;
    if (this.position === null || parent === null || kind === undefined || kind === 'crosshair') {
      this.element.style.display = 'none';
      return;
    }
    const { left, top } = parent.getBoundingClientRect();
    this.element.style.display = this.cursor.stroke()?.shape.kind === 'stamp' ? 'flex' : 'block';
    this.element.style.transform = `translate(${this.position.x - left}px, ${this.position.y - top}px) translate(-50%, -50%)`;
  }
}
