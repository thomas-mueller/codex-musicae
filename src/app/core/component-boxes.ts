/**
 * core/component-boxes — the connected-component boxes of a page, kept in bounded memory for later use.
 * Requirement: DET-034.
 */
import type { Rect, Size } from './geometry';
import { toPageSpace } from './system-selection';
import type { ConnectedComponent } from './system-selection';

/** One box is packed as x, y, width, height. */
const BOX_FIELDS = 4;

/** How many boxes one page may keep: the page limit, and an equal share of the document limit. */
export function componentBoxCap(pageCount: number, maxPerPage: number, maxPerDocument: number): number {
  return Math.min(maxPerPage, Math.floor(maxPerDocument / Math.max(1, pageCount)));
}

/**
 * The boxes of the `cap` components with the largest pixel areas (equal areas: by y, x, width, height, then input order),
 * packed as x, y, width, height in page display space, in that order. The input is not modified.
 */
export function retainComponentBoxes(components: readonly ConnectedComponent[], bitmap: Size, page: Size, cap: number): Float32Array {
  const kept = [...components]
    .sort(
      (a, b) =>
        b.area - a.area || a.rect.y - b.rect.y || a.rect.x - b.rect.x || a.rect.width - b.rect.width || a.rect.height - b.rect.height,
    )
    .slice(0, Math.max(0, cap));
  const packed = new Float32Array(kept.length * BOX_FIELDS);
  kept.forEach((component, i) => {
    const { x, y, width, height } = toPageSpace(component.rect, bitmap, page);
    packed.set([x, y, width, height], i * BOX_FIELDS);
  });
  return packed;
}

/** The packed boxes as rectangles. */
export function componentBoxRects(packed: Float32Array): Rect[] {
  const rects: Rect[] = [];
  for (let i = 0; i + BOX_FIELDS <= packed.length; i += BOX_FIELDS) {
    const [x = 0, y = 0, width = 0, height = 0] = packed.subarray(i, i + BOX_FIELDS);
    rects.push({ x, y, width, height });
  }
  return rects;
}
