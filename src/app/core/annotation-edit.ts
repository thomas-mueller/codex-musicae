/**
 * core/annotation-edit — erasing and moving: which text or stamp lies under a point, where a moved one ends up and what one
 * such edit does to the annotations. Requirements: ANN-012, ANN-014, ANN-044, ANN-045, ANN-051.
 */
import { placementsAt, slidePointToUser, userPointToSlide } from './annotation';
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

/** A text or a stamp: what can be moved. */
export type MovableNote =
  | { readonly kind: 'text'; readonly note: TextNote }
  | { readonly kind: 'stamp'; readonly note: StampNote };

interface NoteLookup {
  readonly textsOfPage: (pageIndex: number) => readonly TextNote[];
  readonly stampsOfPage: (pageIndex: number) => readonly StampNote[];
  readonly boxOfPage: (pageIndex: number) => PageBox | undefined;
  readonly metrics: TextMetrics;
  readonly shapes: StampShapes;
}

/**
 * ANN-051: the topmost text or stamp under a slide point, with the placement it was hit on: stamps lie above texts, and of
 * one kind the last written is on top. Null if there is none.
 */
export function noteAt(
  composition: SlideComposition,
  slidePoint: Point,
  padPt: number,
  { textsOfPage, stampsOfPage, boxOfPage, metrics, shapes }: NoteLookup,
): { readonly item: MovableNote; readonly placement: InkTransform } | null {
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
