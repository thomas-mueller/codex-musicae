/**
 * core/stamp-note — a stamp: a symbol placed on a page. Requirements: ANN-032, ANN-033, ANN-047, ANN-012, SAV-018.
 * Positions are PDF user space; a stamp reads upright for the page rotation it was placed with (DEC-201).
 */
import { inkTransforms, touchesPlacement } from './annotation';
import type { SlideComposition } from './composition';
import type { PageBox, PageRotation, Point, Size } from './geometry';
import { boundsOfBox, readingDirections, textPlacement } from './text-note';
import type { TextPlacement } from './text-note';

export interface StampNote {
  readonly id: string;
  readonly pageIndex: number;
  /** The middle of the stamp, PDF user space of the page. */
  readonly at: Point;
  readonly symbol: string;
  /** The size of one em in points. */
  readonly sizePt: number;
  readonly color: string; // '#RRGGBB'
  readonly rotate: PageRotation;
}

/**
 * The box [left, bottom, right, top] of a stamp in ems, y up, and what fills it: an outline in ems or a line of text, which
 * may be followed by an outline (the sharp or flat of a note name): the text ends at `textRight`, the outline follows it.
 */
export type StampShape = { readonly box: readonly [number, number, number, number] } & (
  | { readonly path: string }
  | { readonly text: string; readonly italic?: boolean; readonly textRight?: number; readonly accidental?: string }
);

/** The shape of a symbol id; undefined for a symbol this version of the app does not have. */
export type StampShapes = Readonly<Record<string, StampShape>>;

/** One undoable change of the stamps: place (no `before`), change (both) or delete (no `after`). ANN-014 */
export interface StampAction {
  readonly kind: 'stamp';
  readonly before: StampNote | null;
  readonly after: StampNote | null;
}

/** One command of an outline: move, line, cubic curve or close; the numbers are x, y pairs. */
export interface PathCommand {
  readonly op: 'M' | 'L' | 'C' | 'Z';
  readonly values: readonly number[];
}

const COMMAND = /([MLCZ])([^MLCZ]*)/g;

/** The commands of an outline written as M, L, C and Z with absolute coordinates. */
export function parsePath(path: string): PathCommand[] {
  return Array.from(path.matchAll(COMMAND), ([, op, rest = '']) => ({
    op: op as PathCommand['op'],
    values: rest.trim() === '' ? [] : rest.trim().split(/\s+/).map(Number),
  }));
}

/** The size of the box as it reads, in points. */
export function stampBoxSize({ box: [left, bottom, right, top] }: StampShape, sizePt: number): Size {
  return { width: (right - left) * sizePt, height: (top - bottom) * sizePt };
}

/** The corners of the box in user space as [x0, y0, x1, y1] (the annotation's rectangle). */
export function stampRect(note: StampNote, shape: StampShape): [number, number, number, number] {
  const { width, height } = stampBoxSize(shape, note.sizePt);
  const { right, down } = readingDirections(note.rotate);
  const halfX = (Math.abs(right.x) * width + Math.abs(down.x) * height) / 2;
  const halfY = (Math.abs(right.y) * width + Math.abs(down.y) * height) / 2;
  return [note.at.x - halfX, note.at.y - halfY, note.at.x + halfX, note.at.y + halfY];
}

export function stampCenterOfRect([x0, y0, x1, y1]: readonly [number, number, number, number]): Point {
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}

/** One occurrence of a stamp on a slide; `origin` is the top-left corner of its box as it reads. */
export interface PlacedStamp extends TextPlacement {
  readonly note: StampNote;
  readonly shape: StampShape;
}

/** ANN-012: every stamp of a page in every placement of that page whose box touches the slide (as `placeStrokes`). */
export function placeStamps(
  composition: SlideComposition,
  stampsOfPage: (pageIndex: number) => readonly StampNote[],
  boxOfPage: (pageIndex: number) => PageBox | undefined,
  shapes: StampShapes,
): PlacedStamp[] {
  const placed: PlacedStamp[] = [];
  for (const placement of inkTransforms(composition)) {
    const box = boxOfPage(placement.pageIndex);
    if (!box) {
      continue;
    }
    for (const note of stampsOfPage(placement.pageIndex)) {
      const shape = shapes[note.symbol];
      if (!shape) {
        continue;
      }
      const size = stampBoxSize(shape, note.sizePt);
      const { origin: middle, right, down } = textPlacement(placement, box, note);
      const origin = {
        x: middle.x - (size.width * right.x + size.height * down.x) / 2,
        y: middle.y - (size.width * right.y + size.height * down.y) / 2,
      };
      const where = { origin, right, down };
      if (touchesPlacement(composition, placement, boundsOfBox(where, size))) {
        placed.push({ note, shape, ...where });
      }
    }
  }
  return placed;
}

/** ANN-047: the latest used stamps, the last used first, each once and at most `capacity`. */
export function usedStamp(recent: readonly string[], symbol: string, capacity: number): string[] {
  return [symbol, ...recent.filter((other) => other !== symbol)].slice(0, capacity);
}
