import { computed, Injectable, signal } from '@angular/core';
import type { Signal } from '@angular/core';

import type { Movable, Point, Rect, SlideComposition } from '../core';
import type { StrokeStyle } from '../state/tool-settings.store';

/** Where a stroke is shown while it is drawn; points in the units of its place. */
interface LiveStroke {
  begin(style: StrokeStyle): void;
  add(points: readonly Point[]): void;
  clear(): void;
}

/** What is drawn on under a pointer: a page. Its geometry is the one of the moment it was asked for. */
export interface DrawPlace {
  readonly composition: SlideComposition;
  /** Screen px per unit of the composition. */
  readonly pxPerUnit: number;
  /** A client position in units of the composition. */
  toUnits(client: Point): Point;
  readonly live: LiveStroke;
}

/** The view that is drawn on, as the drawing tools see it: the pages. ANN-062 */
export interface DrawSurface {
  /** Screen px per unit, for the size of the cursor; 0 while there is nothing to draw on. */
  readonly scale: Signal<number>;
  /** `stage` is the box of the element that takes the pointers. Null where nothing can be drawn on. */
  at(client: Point, stage: Rect): DrawPlace | null;
  /** The eraser and a drag hide what they have taken (strokes, texts, stamps, by id); an empty set shows all again. */
  hide(ids: ReadonlySet<string>): void;
  /** Shows the one being moved `delta` units from its place, which stays empty meanwhile. */
  drag(item: Movable, delta: Point): void;
  /** Back to showing the document as it is. */
  drop(): void;
}

/** The one view that is drawn on now. */
@Injectable({ providedIn: 'root' })
export class DrawSurfaces {
  private readonly current = signal<DrawSurface | null>(null);
  private readonly gone: (() => void)[] = [];
  readonly scale = computed(() => this.current()?.scale() ?? 0);

  /** The returned function removes the surface; gestures that are running on it end first. */
  attach(surface: DrawSurface): () => void {
    this.current.set(surface);
    return () => {
      this.gone.forEach((end) => end());
      if (this.current() === surface) {
        this.current.set(null);
      }
    };
  }

  /** `end` is called whenever a surface goes away. */
  onGone(end: () => void): void {
    this.gone.push(end);
  }

  at(client: Point, stage: Rect): DrawPlace | null {
    return this.current()?.at(client, stage) ?? null;
  }

  hide(ids: ReadonlySet<string>): void {
    this.current()?.hide(ids);
  }

  drag(item: Movable, delta: Point): void {
    this.current()?.drag(item, delta);
  }

  drop(): void {
    this.current()?.drop();
  }
}
