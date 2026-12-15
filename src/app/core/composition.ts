/**
 * core/composition — layout of one slide (what page content goes where). Requirements: SLD-007, SLD-008, SLD-009, SLD-021,
 * SLD-029.
 * Slide space: PDF units, origin top-left of the composed picture, size width x plan.height, where width is plan.width or,
 * in a wider stage, the width of the stage (SLD-029). Page content is never scaled here; the renderer applies the display
 * scale. Regions without page content simply stay empty.
 */
import type { Rect, Size } from './geometry';
import type { SlidePlan, SystemGeom } from './slides';

type ContentKind = 'region' | 'filler-top' | 'filler-bottom' | 'neighbor-top' | 'neighbor-bottom';

export interface SlideContent {
  readonly kind: ContentKind;
  /**
   * Index into plan.regions: the region itself; for 'filler-top' always 0; for 'filler-bottom' the last region; for a
   * 'neighbor-*' content the index of the region in the neighboring slide it is cut from.
   */
  readonly regionIndex: number;
  readonly pageIndex: number;
  /** Part of the page to draw, display space, always inside the page bounds. */
  readonly source: Rect;
  /** Position on the slide; same width and height as `source` (no scaling). */
  readonly dest: Rect;
}

export interface SlideComposition {
  readonly width: number;
  readonly height: number;
  /** (height - stackHeight) / 2: the top of the first region. */
  readonly stackTop: number;
  /**
   * Order: regions top to bottom, then the band above (nearest to the stack first), then the band below (only those that
   * are not empty).
   */
  readonly contents: readonly SlideContent[];
  /**
   * Dimming overlays, sorted by y, non-overlapping: the slide's width, widened by the filler content beside it; a band of
   * neighboring slides (SLD-008) is dimmed over the whole picture width.
   */
  readonly overlays: readonly Rect[];
}

/** SLD-008: the slides before and after the one composed, nearest first, in playing order; read lazily. */
interface SlideNeighbors {
  readonly before: Iterable<SlidePlan>;
  readonly after: Iterable<SlidePlan>;
}

/** The neighbors of `slides[index]`. */
export function slidesAround(slides: readonly SlidePlan[], index: number): SlideNeighbors {
  return {
    before: {
      *[Symbol.iterator]() {
        for (let i = index - 1; i >= 0; i--) {
          yield slides[i]!;
        }
      },
    },
    after: {
      *[Symbol.iterator]() {
        for (let i = index + 1; i < slides.length; i++) {
          yield slides[i]!;
        }
      },
    },
  };
}

const EPSILON = 1e-9;

/**
 * SLD-008: the space above and below the stack shows the neighboring slides in playing order (`SlideNeighbors`): above, the
 * end of the previous slide's stack, below the start of the next one's; where that slide is shorter than the space, the one
 * after it follows, and where there is none (before the first, after the last slide) the PDF area next to the outermost
 * piece placed. Such a band is dimmed completely. Without `around` the space shows the PDF areas next to the stack.
 *
 * Algorithm (W = max(plan.width, wanted), H = plan.height, EPS = 1e-9, inset = (W - plan.width) / 2):
 *  stackTop = (H - plan.stackHeight) / 2;  y = stackTop
 *  onSlide  = set of system indices firstSystem..lastSystem of all regions
 *  For region k (cx = area.x + area.width / 2):
 *     desired = (cx - W/2, area.y, W, area.height);  source = desired ∩ page rect (0, 0, page.width, page.height)
 *     if source is non-empty: dest = (source.x - desired.x, y + (source.y - desired.y), source.width, source.height)
 *     y += area.height
 *  filler-top (if stackTop > EPS), first region r0: desired = (cx0 - W/2, r0.area.y - stackTop, W, stackTop);
 *     source = desired ∩ page; dest = (source.x - desired.x, source.y - desired.y, ...)   (the filler starts at slide y = 0)
 *  filler-bottom (if H - (stackTop + stackHeight) > EPS), last region rl: top = stackTop + stackHeight;
 *     desired = (cxl - W/2, rl.area.y + rl.area.height, W, H - top);  source = desired ∩ page;
 *     dest = (source.x - desired.x, top + (source.y - desired.y), ...)
 *  With `around`, the band above (height stackTop, cursor = stackTop, going up) takes the regions of the slides before, nearest
 *     slide first and from its last region up: a region contributes h = min(area.height, cursor) of its lower end, desired =
 *     (cx - W/2, area.y + area.height - h, W, h), at slide y cursor - h; cursor -= h. The band below mirrors it from the
 *     first region down. What is left when the slides run out is a filler-top/-bottom next to the outermost piece taken.
 *     A band of 'neighbor-*' contents gives one overlay (0, top, W, covered height).
 *  Overlays, for each filler content with a non-empty source: for every system S on the filler's page that is NOT in onSlide,
 *     take the vertical interval of S.padded intersected with [source.y, source.y + source.height]; keep it if its length > EPS;
 *     map to slide space (dest.y + (start - source.y)); merge intervals that overlap or touch; emit Rect(x0, y, x1 - x0,
 *     length) with x0 = min(inset, dest.x) and x1 = max(inset + plan.width, dest.x + dest.width): never bare strip.
 *  Finally sort all overlays by y (fillers do not overlap each other, so no merging across them is needed).
 */
export function composeSlide(
  plan: SlidePlan,
  systems: readonly SystemGeom[],
  pages: readonly Size[],
  wanted = plan.width,
  around?: SlideNeighbors,
): SlideComposition {
  const { height: H, regions } = plan;
  const W = Math.max(plan.width, wanted);
  const inset = (W - plan.width) / 2;
  const stackTop = (H - plan.stackHeight) / 2;
  const onSlide = new Set<number>();
  for (const region of regions) {
    for (let s = region.firstSystem; s <= region.lastSystem; s++) {
      onSlide.add(s);
    }
  }

  const contents: SlideContent[] = [];
  const centerX = (r: Rect): number => r.x + r.width / 2;
  const clipToPage = (desired: Rect, pageIndex: number): Rect | null => {
    const page = pages[pageIndex];
    if (!page) {
      return null;
    }
    const x0 = Math.max(desired.x, 0);
    const y0 = Math.max(desired.y, 0);
    const x1 = Math.min(desired.x + desired.width, page.width);
    const y1 = Math.min(desired.y + desired.height, page.height);
    return x1 - x0 > 0 && y1 - y0 > 0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
  };
  const place = (into: SlideContent[], kind: ContentKind, regionIndex: number, pageIndex: number, desired: Rect, slideY: number): void => {
    const source = clipToPage(desired, pageIndex);
    if (source) {
      const dest = { x: source.x - desired.x, y: slideY + (source.y - desired.y), width: source.width, height: source.height };
      into.push({ kind, regionIndex, pageIndex, source, dest });
    }
  };

  let y = stackTop;
  regions.forEach((region, k) => {
    const { area } = region;
    place(contents, 'region', k, region.pageIndex, { x: centerX(area) - W / 2, y: area.y, width: W, height: area.height }, y);
    y += area.height;
  });

  const first = regions[0];
  const last = regions[regions.length - 1];
  const bottom = stackTop + plan.stackHeight;
  const topBand: SlideContent[] = [];
  const bottomBand: SlideContent[] = [];
  if (first && stackTop > EPSILON) {
    // The edge of the PDF area that the band continues: the top of the first region, or of the last neighbor piece taken.
    let edge: { pageIndex: number; area: Rect } = { pageIndex: first.pageIndex, area: first.area };
    let cursor = stackTop;
    for (const neighbor of around?.before ?? []) {
      for (let k = neighbor.regions.length - 1; k >= 0 && cursor > EPSILON; k--) {
        const region = neighbor.regions[k]!;
        const height = Math.min(region.area.height, cursor);
        const area = { ...region.area, y: region.area.y + region.area.height - height, height };
        place(topBand, 'neighbor-top', k, region.pageIndex, { x: centerX(area) - W / 2, y: area.y, width: W, height }, cursor - height);
        edge = { pageIndex: region.pageIndex, area };
        cursor -= height;
      }
      if (cursor <= EPSILON) {
        break;
      }
    }
    if (cursor > EPSILON) {
      place(topBand, 'filler-top', 0, edge.pageIndex, { x: centerX(edge.area) - W / 2, y: edge.area.y - cursor, width: W, height: cursor }, 0);
    }
  }
  if (last && H - bottom > EPSILON) {
    let edge: { pageIndex: number; area: Rect } = { pageIndex: last.pageIndex, area: last.area };
    let cursor = bottom;
    for (const neighbor of around?.after ?? []) {
      for (let k = 0; k < neighbor.regions.length && H - cursor > EPSILON; k++) {
        const region = neighbor.regions[k]!;
        const height = Math.min(region.area.height, H - cursor);
        const area = { ...region.area, height };
        place(bottomBand, 'neighbor-bottom', k, region.pageIndex, { x: centerX(area) - W / 2, y: area.y, width: W, height }, cursor);
        edge = { pageIndex: region.pageIndex, area };
        cursor += height;
      }
      if (H - cursor <= EPSILON) {
        break;
      }
    }
    if (H - cursor > EPSILON) {
      place(bottomBand, 'filler-bottom', regions.length - 1, edge.pageIndex, { x: centerX(edge.area) - W / 2, y: edge.area.y + edge.area.height, width: W, height: H - cursor }, cursor);
    }
  }

  contents.push(...topBand, ...bottomBand);

  const overlays: Rect[] = [];
  // SLD-009: the neighboring slides are not this slide: each band of them is dimmed over the whole picture.
  for (const band of [topBand, bottomBand]) {
    const pieces = band.filter((c) => c.kind === 'neighbor-top' || c.kind === 'neighbor-bottom');
    if (pieces.length > 0) {
      const y = Math.min(...pieces.map((c) => c.dest.y));
      const end = Math.max(...pieces.map((c) => c.dest.y + c.dest.height));
      overlays.push({ x: 0, y, width: W, height: end - y });
    }
  }
  for (const filler of contents.filter((c) => c.kind === 'filler-top' || c.kind === 'filler-bottom')) {
    const intervals: Array<[number, number]> = [];
    const top = filler.source.y;
    const end = top + filler.source.height;
    for (const system of systems) {
      if (system.pageIndex !== filler.pageIndex || onSlide.has(system.index)) {
        continue;
      }
      const start = Math.max(system.padded.y, top);
      const stop = Math.min(system.padded.y + system.padded.height, end);
      if (stop - start > EPSILON) {
        intervals.push([filler.dest.y + (start - top), filler.dest.y + (stop - top)]);
      }
    }
    intervals.sort((a, b) => a[0] - b[0]);
    const x = Math.min(inset, filler.dest.x);
    const width = Math.max(inset + plan.width, filler.dest.x + filler.dest.width) - x;
    let current: [number, number] | null = null;
    for (const interval of intervals) {
      if (current && interval[0] <= current[1]) {
        current[1] = Math.max(current[1], interval[1]);
      } else {
        if (current) {
          overlays.push({ x, y: current[0], width, height: current[1] - current[0] });
        }
        current = [interval[0], interval[1]];
      }
    }
    if (current) {
      overlays.push({ x, y: current[0], width, height: current[1] - current[0] });
    }
  }
  overlays.sort((a, b) => a.y - b.y);

  return { width: W, height: H, stackTop, contents, overlays };
}

/** SLD-029: the width, in slide units, of the picture of a slide shown at `scale` in a stage `stageWidth` wide. */
export function pictureWidth(plan: SlidePlan, stageWidth: number, scale: number): number {
  return scale > 0 ? Math.max(plan.width, stageWidth / scale) : plan.width;
}

/**
 * ANN-062: a whole page as a composition of one content that lies where it is, so that what places annotations on a slide
 * places them on a page.
 */
export function pageComposition(pageIndex: number, { width, height }: Size): SlideComposition {
  const page = { x: 0, y: 0, width, height };
  return { width, height, stackTop: 0, contents: [{ kind: 'region', regionIndex: 0, pageIndex, source: page, dest: page }], overlays: [] };
}
