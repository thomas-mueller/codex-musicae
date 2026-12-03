/**
 * core/annotation-edit — erasing and moving: which annotation lies under a point, where a moved one ends up and what one
 * such edit does to the annotations. Requirements: ANN-012, ANN-014, ANN-044, ANN-045, ANN-052, ANN-054.
 */
import { placementsAt, slidePointToUser, strokeHit, userPointToSlide } from './annotation';
import type { InkStroke, InkTransform } from './annotation';
import type { SlideComposition } from './composition';
import type { PageBox, Point } from './geometry';
import { stampRect } from './stamp-note';
import type { StampNote, StampShapes } from './stamp-note';
import { applyTextAction, textHit } from './text-note';
import type { TextMetrics, TextNote } from './text-note';

/** Annotations of the three kinds. */
export interface AnnotationSet {
  readonly strokes: readonly InkStroke[];
  readonly texts: readonly TextNote[];
  readonly stamps: readonly StampNote[];
}

export const NO_ANNOTATIONS: AnnotationSet = { strokes: [], texts: [], stamps: [] };

/** One undoable edit of several annotations: `before` goes, `after` comes. Erasing has no `after`. */
export interface EditAction {
  readonly kind: 'edit';
  readonly before: AnnotationSet;
  readonly after: AnnotationSet;
}

/** The effect of an edit on each list: the ones of one side are removed (by id), those of the other appended. */
export function applyEditAction(annotations: AnnotationSet, { before, after }: EditAction, direction: 'undo' | 'redo'): AnnotationSet {
  const [gone, added] = direction === 'redo' ? [before, after] : [after, before];
  const apply = <T extends { readonly id: string }>(list: readonly T[], removed: readonly T[], appended: readonly T[]): readonly T[] => {
    const kept = removed.reduce((rest, one) => applyTextAction(rest, { before: one, after: null }, 'redo'), [...list]);
    return appended.reduce((rest, one) => applyTextAction(rest, { before: null, after: one }, 'redo'), kept);
  };
  return {
    strokes: apply(annotations.strokes, gone.strokes, added.strokes),
    texts: apply(annotations.texts, gone.texts, added.texts),
    stamps: apply(annotations.stamps, gone.stamps, added.stamps),
  };
}

/** True if the user-space point is on the box of the stamp or at most `padPt` beside it. */
export function stampHit(note: StampNote, shapes: StampShapes, p: Point, padPt: number): boolean {
  const shape = shapes[note.symbol];
  if (!shape) {
    return false;
  }
  const [x0, y0, x1, y1] = stampRect(note, shape);
  return p.x >= x0 - padPt && p.x <= x1 + padPt && p.y >= y0 - padPt && p.y <= y1 + padPt;
}

/** One annotation: what can be moved. */
export type Movable =
  | { readonly kind: 'text'; readonly note: TextNote }
  | { readonly kind: 'stamp'; readonly note: StampNote }
  | { readonly kind: 'stroke'; readonly note: InkStroke };

interface NoteLookup {
  readonly textsOfPage: (pageIndex: number) => readonly TextNote[];
  readonly stampsOfPage: (pageIndex: number) => readonly StampNote[];
  readonly boxOfPage: (pageIndex: number) => PageBox | undefined;
  readonly metrics: TextMetrics;
  readonly shapes: StampShapes;
  /** Only the mover takes strokes (ANN-052); without it they are not looked at. */
  readonly strokesOfPage?: (pageIndex: number) => readonly InkStroke[];
}

/**
 * ANN-052: the topmost annotation under a slide point, with the placement it was hit on: stamps lie above texts, texts above
 * pen strokes and these above the highlighter; of one kind the last written is on top. Null if there is none.
 */
export function annotationAt(
  composition: SlideComposition,
  slidePoint: Point,
  padPt: number,
  { textsOfPage, stampsOfPage, strokesOfPage, boxOfPage, metrics, shapes }: NoteLookup,
): { readonly item: Movable; readonly placement: InkTransform } | null {
  const under = placementsAt(composition, slidePoint).flatMap((placement) => {
    const box = boxOfPage(placement.pageIndex);
    return box ? [{ placement, user: slidePointToUser(placement, box, slidePoint) }] : [];
  });
  for (const { placement, user } of under) {
    const note = [...stampsOfPage(placement.pageIndex)].reverse().find((candidate) => stampHit(candidate, shapes, user, padPt));
    if (note) {
      return { item: { kind: 'stamp', note }, placement };
    }
  }
  for (const { placement, user } of under) {
    const note = [...textsOfPage(placement.pageIndex)].reverse().find((candidate) => textHit(candidate, user, padPt, metrics));
    if (note) {
      return { item: { kind: 'text', note }, placement };
    }
  }
  for (const highlighter of strokesOfPage ? [false, true] : []) {
    for (const { placement, user } of under) {
      const note = [...(strokesOfPage?.(placement.pageIndex) ?? [])]
        .reverse()
        .find((stroke) => stroke.multiply === highlighter && strokeHit(stroke, user, padPt));
      if (note) {
        return { item: { kind: 'stroke', note }, placement };
      }
    }
  }
  return null;
}

/** Where something is shown: a placement of a page on the slide, and that page's box. */
export interface PlacedPage {
  readonly placement: InkTransform;
  readonly box: PageBox;
}

/**
 * ANN-051: the text or stamp after a drag by `delta` (slide units) from where it was shown (`from`) onto what is shown where
 * it was dropped (`to`): it belongs to that page and looks as far moved as it was dragged. Only on another page does it take
 * over that page's rotation. It gets the new id, because a move replaces the annotation (DEC-201).
 */
export function movedNote<T extends TextNote | StampNote>(note: T, newId: string, from: PlacedPage, to: PlacedPage, delta: Point): T {
  const start = userPointToSlide(from.placement, from.box, note.at);
  const at = slidePointToUser(to.placement, to.box, { x: start.x + delta.x, y: start.y + delta.y });
  const pageIndex = to.placement.pageIndex;
  return { ...note, id: newId, pageIndex, at, rotate: pageIndex === note.pageIndex ? note.rotate : to.box.rotate };
}

/** ANN-052: a stroke after a drag, as `movedNote`: every point looks as far moved as it was dragged. */
export function movedStroke(stroke: InkStroke, newId: string, from: PlacedPage, to: PlacedPage, delta: Point): InkStroke {
  const points = stroke.points.map((point) => {
    const shown = userPointToSlide(from.placement, from.box, point);
    return slidePointToUser(to.placement, to.box, { x: shown.x + delta.x, y: shown.y + delta.y });
  });
  return { ...stroke, id: newId, pageIndex: to.placement.pageIndex, points };
}

/**
 * ANN-054: the topmost stamp of the page that a stamp placed with its middle on `at` would overlap; boxes that only touch do
 * not. Undefined if there is none, or the symbol is unknown.
 */
export function overlappedStamp(placed: StampNote, stamps: readonly StampNote[], shapes: StampShapes): StampNote | undefined {
  const shape = shapes[placed.symbol];
  if (!shape) {
    return undefined;
  }
  const [x0, y0, x1, y1] = stampRect(placed, shape);
  return [...stamps].reverse().find((other) => {
    const otherShape = shapes[other.symbol];
    if (!otherShape) {
      return false;
    }
    const [a0, b0, a1, b1] = stampRect(other, otherShape);
    return a0 < x1 && a1 > x0 && b0 < y1 && b1 > y0;
  });
}
