/**
 * core/slide-shape — the shape of a whole slide on a page, and which of several to mark. Requirement: SLD-033.
 */
import type { Rect } from './geometry';
import type { SlidePlan } from './slides';

/** Measuring noise of scroll positions, in the units of the rectangles. */
const VIEW_SLACK = 0.5;

interface SlideShape {
  readonly pageIndex: number;
  /** Page display space; it may reach beyond the page. */
  readonly rect: Rect;
}

/**
 * The full slide (width × height) over the page of its first region, placed as the slide shows that region: centred
 * across it, and the stack of all regions centred vertically (SLD-007, SLD-008). Null without a region.
 */
export function slideShape(plan: SlidePlan): SlideShape | null {
  const first = plan.regions[0];
  if (!first) {
    return null;
  }
  const { x, y, width } = first.area;
  return {
    pageIndex: first.pageIndex,
    rect: { x: x + (width - plan.width) / 2, y: y - (plan.height - plan.stackHeight) / 2, width: plan.width, height: plan.height },
  };
}

const topmost = (rects: readonly Rect[]): Rect | null =>
  rects.reduce<Rect | null>((best, rect) => (best === null || rect.y < best.y ? rect : best), null);

/** The topmost rectangle that lies completely in `view`, else the topmost one that is partly in it, else null. */
export function pickInView(rects: readonly Rect[], view: Rect): Rect | null {
  const right = view.x + view.width;
  const bottom = view.y + view.height;
  const whole = (r: Rect): boolean =>
    r.x >= view.x - VIEW_SLACK && r.y >= view.y - VIEW_SLACK && r.x + r.width <= right + VIEW_SLACK && r.y + r.height <= bottom + VIEW_SLACK;
  const part = (r: Rect): boolean => r.x < right && r.x + r.width > view.x && r.y < bottom && r.y + r.height > view.y;
  return topmost(rects.filter(whole)) ?? topmost(rects.filter(part));
}
