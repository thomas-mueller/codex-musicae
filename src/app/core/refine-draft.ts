/**
 * core/refine-draft — the rectangle of the refine tool before it is saved, and the pages the tools work on.
 * Requirements: ORG-034, ORG-040.
 *
 * Points and rectangles are in page display space. The rectangle is drawn by a drag and changed by its four corners and
 * four edges; it cannot be moved as a whole. All functions return new objects; inputs are never mutated.
 */
import { usablePrefix } from './detection-queue';
import type { PageState } from './detection-queue';
import type { Point, Rect, Size } from './geometry';

/** A corner or edge by its compass direction. */
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

/** The rectangle between two points of a drag, in any direction, kept inside the page. */
export function rectFromDrag(from: Point, to: Point, page: Size): Rect {
  const clampX = (x: number): number => Math.min(page.width, Math.max(0, x));
  const clampY = (y: number): number => Math.min(page.height, Math.max(0, y));
  const x = Math.min(clampX(from.x), clampX(to.x));
  const y = Math.min(clampY(from.y), clampY(to.y));
  return { x, y, width: Math.max(clampX(from.x), clampX(to.x)) - x, height: Math.max(clampY(from.y), clampY(to.y)) - y };
}

/**
 * The corner or edge of `rect` within `slop` of `point`, or null. A corner wins over an edge; where a small rectangle has
 * both opposite edges in reach, the nearer one counts.
 */
export function handleAt(rect: Rect, point: Point, slop: number): Handle | null {
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  if (point.x < rect.x - slop || point.x > right + slop || point.y < rect.y - slop || point.y > bottom + slop) {
    return null;
  }
  const side = <A extends string, B extends string>(value: number, low: number, high: number, a: A, b: B): A | B | '' => {
    const toLow = Math.abs(value - low);
    const toHigh = Math.abs(value - high);
    return Math.min(toLow, toHigh) > slop ? '' : toLow <= toHigh ? a : b;
  };
  const handle = `${side(point.y, rect.y, bottom, 'n', 's')}${side(point.x, rect.x, right, 'w', 'e')}` as const;
  return handle === '' ? null : handle;
}

/** `rect` with the edges of `handle` moved to `point`; an edge dragged past the opposite one changes places with it. */
export function resizeRect(rect: Rect, handle: Handle, point: Point, page: Size): Rect {
  const left = handle.includes('w') ? point.x : rect.x;
  const top = handle.includes('n') ? point.y : rect.y;
  const right = handle.includes('e') ? point.x : rect.x + rect.width;
  const bottom = handle.includes('s') ? point.y : rect.y + rect.height;
  return rectFromDrag({ x: left, y: top }, { x: right, y: bottom }, page);
}

/**
 * ORG-040: the tools work on a page whose detection has finished (also without a result: failed or skipped) and whose
 * systems are in use, not provisional. `rerunTarget` is undefined without a rerun, null while all pages are rerun, else the
 * page being rerun. While V1 marks wait for their migration no page can be edited.
 */
export function refinablePage(
  pageIndex: number,
  states: readonly PageState[],
  rerunTarget: number | null | undefined,
  marksPending: boolean,
): boolean {
  return !marksPending && rerunTarget !== null && rerunTarget !== pageIndex && pageIndex >= 0 && pageIndex < usablePrefix(states);
}
