/**
 * core/boxes — editing the system boxes of a page by hand, and the hint box that snaps a drawn rectangle to the content.
 * Requirements: ORG-036, ORG-037, ORG-038, ORG-039.
 *
 * `boxes` are the systems of one page in page display space; the number of a system on its page is its 1-based position in
 * reading order (`readingOrder`), the same order `flattenSystems` counts in. The marks follow with `insertMarksOfSystem`
 * and `removeMarksOfSystem` (`core/marks`). All functions return new objects; inputs are never mutated.
 */
import { paddedArea } from './detection';
import { readingOrder, rectUnion, roundDecimals } from './geometry';
import type { Rect, Size } from './geometry';

export interface InsertedSystem {
  /** The systems of the page in reading order, the new one among them. */
  readonly boxes: Rect[];
  /** 1-based number of the new system on its page. */
  readonly system: number;
}

/**
 * ORG-036: adds `rect` as a system of a page of size `page`. The rectangle is clamped to the page and rounded as it is
 * saved, so that its place cannot change by saving and opening again; the other boxes stay as they are. Null if no width
 * or no height is left. A box with the same top and left as an existing one comes after it. Overlapping boxes are allowed:
 * nothing is removed or merged.
 */
export function insertSystem(page: Size, boxes: readonly Rect[], rect: Rect): InsertedSystem | null {
  const clamped = paddedArea(rect, 0, page);
  const box: Rect = {
    x: roundDecimals(clamped.x),
    y: roundDecimals(clamped.y),
    width: roundDecimals(clamped.width),
    height: roundDecimals(clamped.height),
  };
  if (box.width <= 0 || box.height <= 0) {
    return null;
  }
  // the sort is stable: the new box, listed last, comes after one with the same top and left
  const sorted = [...boxes, box].sort(readingOrder);
  return { boxes: sorted, system: sorted.indexOf(box) + 1 };
}

/** ORG-039: the boxes in reading order without the system with the 1-based number `system`, or null if there is none. */
export function removeSystem(boxes: readonly Rect[], system: number): Rect[] | null {
  if (!Number.isInteger(system) || system < 1 || system > boxes.length) {
    return null;
  }
  return [...boxes].sort(readingOrder).filter((_box, i) => i !== system - 1);
}

/**
 * ORG-037, ORG-038: the smallest rectangle containing every component box that lies fully inside `rect` (edges included),
 * or null when none does.
 */
export function hintBox(rect: Rect, components: readonly Rect[]): Rect | null {
  const inside = components.filter((component) => liesInside(component, rect));
  return inside.length === 0 ? null : inside.reduce(rectUnion);
}

function liesInside(inner: Rect, outer: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}
