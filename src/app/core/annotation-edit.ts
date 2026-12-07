/**
 * core/annotation-edit — erasing and moving: which annotation lies under a point, where a moved one ends up and what one
 * such edit does to the annotations. Requirements: ANN-012, ANN-014, ANN-044, ANN-045, ANN-052, ANN-054.
 */
import { strokeHit } from './annotation';
import type { InkStroke } from './annotation';
import { displayToUser, userToDisplay } from './geometry';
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

/** What one page holds. */
interface PageNotes {
  readonly texts: readonly TextNote[];
  readonly stamps: readonly StampNote[];
  /** Only the mover takes strokes (ANN-052); without them they are not looked at. */
  readonly strokes?: readonly InkStroke[];
  readonly metrics: TextMetrics;
  readonly shapes: StampShapes;
}

/**
 * ANN-052: the topmost annotation under a point of a page (user space): stamps lie above texts, texts above pen strokes and
 * these above the highlighter; of one kind the last written is on top. Null if there is none.
 */
export function annotationAt(at: Point, padPt: number, { texts, stamps, strokes = [], metrics, shapes }: PageNotes): Movable | null {
  const stamp = [...stamps].reverse().find((candidate) => stampHit(candidate, shapes, at, padPt));
  if (stamp) {
    return { kind: 'stamp', note: stamp };
  }
  const text = [...texts].reverse().find((candidate) => textHit(candidate, at, padPt, metrics));
  if (text) {
    return { kind: 'text', note: text };
  }
  for (const highlighter of [false, true]) {
    const stroke = [...strokes].reverse().find((candidate) => candidate.multiply === highlighter && strokeHit(candidate, at, padPt));
    if (stroke) {
      return { kind: 'stroke', note: stroke };
    }
  }
  return null;
}

/** A page something is dropped on: which one, and its box. */
export interface PlacedPage {
  readonly pageIndex: number;
  readonly box: PageBox;
}

/**
 * ANN-051: the text or stamp after a drag by `delta` (display units of a page) from its page, whose box is `from`, onto the
 * page `to`: it belongs to that page and lies there as far from the corner as before, plus the drag. Only on another page
 * does it take over that page's rotation. It gets the new id, because a move replaces the annotation (DEC-201).
 */
export function movedNote<T extends TextNote | StampNote>(note: T, newId: string, from: PageBox, to: PlacedPage, delta: Point): T {
  const at = movedPoint(note.at, from, to.box, delta);
  return { ...note, id: newId, pageIndex: to.pageIndex, at, rotate: to.pageIndex === note.pageIndex ? note.rotate : to.box.rotate };
}

/** ANN-052: a stroke after a drag, as `movedNote`: every point moves as far as it was dragged. */
export function movedStroke(stroke: InkStroke, newId: string, from: PageBox, to: PlacedPage, delta: Point): InkStroke {
  const points = stroke.points.map((point) => movedPoint(point, from, to.box, delta));
  return { ...stroke, id: newId, pageIndex: to.pageIndex, points };
}

function movedPoint(point: Point, from: PageBox, to: PageBox, delta: Point): Point {
  const shown = userToDisplay(point, from);
  return displayToUser({ x: shown.x + delta.x, y: shown.y + delta.y }, to);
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
