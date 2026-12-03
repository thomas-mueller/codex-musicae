/**
 * core/text-note — a text annotation: what it holds, how large it is and where it lies. Requirements: ANN-040…ANN-042,
 * ANN-012, SAV-018. Positions are PDF user space; "right" and "down" are the directions in which the text reads (DEC-201).
 */
import { inkTransforms, placementsAt, slidePointToUser, userPointToSlide } from './annotation';
import type { InkTransform } from './annotation';
import type { SlideComposition } from './composition';
import { PAGE_ROTATIONS } from './geometry';
import type { PageBox, PageRotation, Point, Rect, Size } from './geometry';

export interface TextNote {
  readonly id: string;
  readonly pageIndex: number;
  /** The top-left corner as the text reads, PDF user space of the page. */
  readonly at: Point;
  /** Lines separated by '\n'; never blank. */
  readonly text: string;
  readonly sizePt: number;
  readonly color: string; // '#RRGGBB'
  /** The page rotation the text was written upright for. */
  readonly rotate: PageRotation;
}

export interface TextMetrics {
  /** Advance width per character, in `unitsPerSize` per text size; its keys are the characters a text can hold. */
  readonly advances: Readonly<Record<string, number>>;
  readonly unitsPerSize: number;
  /** In text sizes. */
  readonly lineHeight: number;
  /** From the top of a line to its baseline, in text sizes. */
  readonly ascent: number;
}

/** One undoable change of the texts: add (no `before`), change (both) or delete (no `after`). ANN-014 */
export interface TextAction {
  readonly kind: 'text';
  readonly before: TextNote | null;
  readonly after: TextNote | null;
}

const LINE_BREAKS = /\r\n?/g;
const TAB = /\t/g;

/** Line breaks become '\n', tabs spaces; characters the font cannot write are left out (LIM-044). */
export function sanitizeText(value: string, metrics: TextMetrics): string {
  return Array.from(value.replace(LINE_BREAKS, '\n').replace(TAB, ' '))
    .filter((character) => character === '\n' || Object.hasOwn(metrics.advances, character))
    .join('');
}

/** Without the blank space and the empty lines at the end; '' for a blank text (ANN-042). */
export function trimmedText(value: string): string {
  return value.trim() === '' ? '' : value.trimEnd();
}

export function textLines(text: string): string[] {
  return text.split('\n');
}

/** The sum of the single advances: the text in the file is not kerned (DEC-201). */
export function lineWidth(line: string, sizePt: number, metrics: TextMetrics): number {
  const units = Array.from(line).reduce((sum, character) => sum + (metrics.advances[character] ?? 0), 0);
  return (units * sizePt) / metrics.unitsPerSize;
}

/** The box of the text as it reads, in points. */
export function textBoxSize(text: string, sizePt: number, metrics: TextMetrics): Size {
  const lines = textLines(text);
  return { width: Math.max(...lines.map((line) => lineWidth(line, sizePt, metrics))), height: lines.length * sizePt * metrics.lineHeight };
}

/** Right and down as a text reads, in user space, for the page rotations in the order of PAGE_ROTATIONS. */
const DIRECTIONS: ReadonlyArray<{ readonly right: Point; readonly down: Point }> = [
  { right: { x: 1, y: 0 }, down: { x: 0, y: -1 } },
  { right: { x: 0, y: 1 }, down: { x: 1, y: 0 } },
  { right: { x: -1, y: 0 }, down: { x: 0, y: 1 } },
  { right: { x: 0, y: -1 }, down: { x: -1, y: 0 } },
];

/** The user-space directions in which a text for this page rotation reads. */
export function readingDirections(rotate: PageRotation): { readonly right: Point; readonly down: Point } {
  return DIRECTIONS[PAGE_ROTATIONS.indexOf(rotate)] as (typeof DIRECTIONS)[number];
}

/** The corners of the box in user space as [x0, y0, x1, y1] (the annotation's rectangle). */
export function textRect(note: TextNote, metrics: TextMetrics): [number, number, number, number] {
  const { width, height } = textBoxSize(note.text, note.sizePt, metrics);
  const { right, down } = readingDirections(note.rotate);
  const far = { x: note.at.x + width * right.x + height * down.x, y: note.at.y + width * right.y + height * down.y };
  return [Math.min(note.at.x, far.x), Math.min(note.at.y, far.y), Math.max(note.at.x, far.x), Math.max(note.at.y, far.y)];
}

/** The inverse of `textRect` for the corner the text starts at: its top left as it reads. */
export function textAnchorOfRect([x0, y0, x1, y1]: readonly [number, number, number, number], rotate: PageRotation): Point {
  const { right, down } = readingDirections(rotate);
  return { x: right.x + down.x > 0 ? x0 : x1, y: right.y + down.y > 0 ? y0 : y1 };
}

/** True if the user-space point is on the box of the text or at most `padPt` beside it. */
export function textHit(note: TextNote, p: Point, padPt: number, metrics: TextMetrics): boolean {
  const { width, height } = textBoxSize(note.text, note.sizePt, metrics);
  const { right, down } = readingDirections(note.rotate);
  const dx = p.x - note.at.x;
  const dy = p.y - note.at.y;
  const u = dx * right.x + dy * right.y;
  const v = dx * down.x + dy * down.y;
  return u >= -padPt && u <= width + padPt && v >= -padPt && v <= height + padPt;
}

/** Where a new text starts when the page is tapped at `slidePoint`: the tap is the left end of the middle of line 1. */
export function newTextAnchor(owner: InkTransform, box: PageBox, slidePoint: Point, sizePt: number, metrics: TextMetrics): Point {
  return slidePointToUser(owner, box, { x: slidePoint.x, y: slidePoint.y - (sizePt * metrics.lineHeight) / 2 });
}

/** One occurrence of a text on a slide. */
export interface TextPlacement {
  /** The top-left corner as it reads, slide space. */
  readonly origin: Point;
  /** One point to the right and one point down, in slide space. */
  readonly right: Point;
  readonly down: Point;
}

export function textPlacement(placement: InkTransform, box: PageBox, note: Pick<TextNote, 'at' | 'rotate'>): TextPlacement {
  const { right, down } = readingDirections(note.rotate);
  const origin = userPointToSlide(placement, box, note.at);
  const toward = (direction: Point): Point => {
    const end = userPointToSlide(placement, box, { x: note.at.x + direction.x, y: note.at.y + direction.y });
    return { x: end.x - origin.x, y: end.y - origin.y };
  };
  return { origin, right: toward(right), down: toward(down) };
}

export interface PlacedText extends TextPlacement {
  readonly note: TextNote;
}

/** ANN-012: every text of a page in every placement of that page whose box touches the slide (as `placeStrokes`). */
export function placeTexts(
  composition: SlideComposition,
  textsOfPage: (pageIndex: number) => readonly TextNote[],
  boxOfPage: (pageIndex: number) => PageBox | undefined,
  metrics: TextMetrics,
): PlacedText[] {
  const placed: PlacedText[] = [];
  for (const placement of inkTransforms(composition)) {
    const box = boxOfPage(placement.pageIndex);
    if (!box) {
      continue;
    }
    for (const note of textsOfPage(placement.pageIndex)) {
      const where = textPlacement(placement, box, note);
      if (touchesSlide(boundsOfBox(where, textBoxSize(note.text, note.sizePt, metrics)), composition)) {
        placed.push({ note, ...where });
      }
    }
  }
  return placed;
}

/** ANN-042: the topmost (last written) text under a slide point, with the placement it was hit on; null if none. */
export function textAt(
  composition: SlideComposition,
  slidePoint: Point,
  textsOfPage: (pageIndex: number) => readonly TextNote[],
  boxOfPage: (pageIndex: number) => PageBox | undefined,
  padPt: number,
  metrics: TextMetrics,
): { readonly note: TextNote; readonly placement: InkTransform } | null {
  for (const placement of placementsAt(composition, slidePoint)) {
    const box = boxOfPage(placement.pageIndex);
    if (!box) {
      continue;
    }
    const user = slidePointToUser(placement, box, slidePoint);
    const note = [...textsOfPage(placement.pageIndex)].reverse().find((candidate) => textHit(candidate, user, padPt, metrics));
    if (note) {
      return { note, placement };
    }
  }
  return null;
}

/** The effect of an action on a list of texts or stamps: the one state is removed (by id), the other appended. */
export function applyTextAction<T extends { readonly id: string }>(
  texts: readonly T[],
  action: { readonly before: T | null; readonly after: T | null },
  direction: 'undo' | 'redo',
): T[] {
  const gone = direction === 'redo' ? action.before : action.after;
  const added = direction === 'redo' ? action.after : action.before;
  const kept = texts.filter((note) => note.id !== gone?.id);
  return added === null || kept.some((note) => note.id === added.id) ? kept : [...kept, added];
}

export function boundsOfBox({ origin, right, down }: TextPlacement, { width, height }: Size): Rect {
  const xs = [0, width * right.x, height * down.x, width * right.x + height * down.x].map((dx) => origin.x + dx);
  const ys = [0, width * right.y, height * down.y, width * right.y + height * down.y].map((dy) => origin.y + dy);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function touchesSlide(bounds: Rect, slide: Size): boolean {
  return bounds.x <= slide.width && bounds.x + bounds.width >= 0 && bounds.y <= slide.height && bounds.y + bounds.height >= 0;
}
