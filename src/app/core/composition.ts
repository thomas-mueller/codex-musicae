/**
 * core/composition — layout of one slide (what page content goes where). Requirements: SLD-007, SLD-008, SLD-009, SLD-021,
 * SLD-029.
 * Slide space: PDF units, origin top-left of the composed picture, size width x plan.height, where width is plan.width or,
 * in a wider stage, the width of the stage (SLD-029). Page content is never scaled here; the renderer applies the display
 * scale. Regions without page content simply stay empty.
 */
import type { Rect, Size } from './geometry';
import type { Region, SlidePlan, SystemGeom } from './slides';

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

interface ComposeOptions {
  /** The slides before and after, for the space above and below (SLD-037). */
  readonly around?: SlideNeighbors;
  /** SLD-038: the height of the picture where the stage is higher than the slide: the stack stays in the middle. */
  readonly height?: number;
}

const NO_MORE: IteratorReturnResult<undefined> = { done: true, value: undefined };

/** The regions of `slides` one after the other, the nearest first: from the last region up for the slides before, else from the first down. */
function* flattenRegions(slides: Iterable<SlidePlan>, reverse: boolean): Generator<{ region: Region; regionIndex: number }> {
  for (const slide of slides) {
    const order = slide.regions.map((region, regionIndex) => ({ region, regionIndex }));
    yield* reverse ? order.reverse() : order;
  }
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
 * SLD-037: the space above and below the stack shows the neighboring slides in playing order (`SlideNeighbors`). Where the
 * system played before the slide is the one right above its first system in print (the system played after, the one right
 * below its last), the page itself continues, as it would for this slide, up to the page edge; after a jump it does not; the rest and every other case take the regions of the slides before (after), nearest
 * first, each cut to the space left, and where none is left the PDF area next to the outermost piece fills what remains.
 * All of it is dimmed completely; only above the first and below the last slide the dimming follows the systems of the PDF
 * area (SLD-009). SLD-038: the picture is `options.height` high where the stage is higher than the slide.
 *
 * Algorithm (W = max(plan.width, wanted), H = max(plan.height, options.height), EPS = 1e-9, inset = (W - plan.width) / 2):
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
 *  With `around`, the band above (height stackTop, going up) first continues the page where the slide before ends on the
 *     page of the first region, then takes the regions of the slides before, nearest slide first and from its last region up: a region contributes h = min(area.height, cursor) of its lower end, desired =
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
  options: ComposeOptions = {},
): SlideComposition {
  const { regions } = plan;
  const { around } = options;
  const H = Math.max(plan.height, options.height ?? 0);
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
    // The pieces before the slide, nearest first: the regions of the slides before, each from its last region up.
    const pieces = flattenRegions(around?.before ?? [], true);
    // What the band continues: the page, the horizontal middle and the top of the content shown so far.
    let edge = { pageIndex: first.pageIndex, x: centerX(first.area), top: first.area.y };
    let space = stackTop; // the height above the content shown so far that is still empty: slide y 0 … space
    let next = pieces.next();
    const takeAbove = (pageIndex: number, x: number, top: number, kind: ContentKind, regionIndex: number): void => {
      const before = topBand.length;
      place(topBand, kind, regionIndex, pageIndex, { x: x - W / 2, y: top - space, width: W, height: space }, 0);
      const piece = topBand[before];
      if (piece) {
        space = piece.dest.y;
        edge = { pageIndex, x, top: piece.source.y };
      }
    };
    // SLD-037: where the system played before is the one just above on the page (not one that a jump leads from), the page
    // itself continues upwards, as it would if the space belonged to this slide; only the dimming differs.
    if (!next.done && next.value.region.pageIndex === first.pageIndex && next.value.region.lastSystem + 1 === first.firstSystem) {
      takeAbove(first.pageIndex, centerX(first.area), first.area.y, 'neighbor-top', next.value.regionIndex);
      next = space > EPSILON ? pieces.next() : NO_MORE;
    }
    while (!next.done && space > EPSILON) {
      const { region, regionIndex } = next.value;
      const height = Math.min(region.area.height, space);
      const area = { ...region.area, y: region.area.y + region.area.height - height, height };
      const before = topBand.length;
      place(topBand, 'neighbor-top', regionIndex, region.pageIndex, { x: centerX(area) - W / 2, y: area.y, width: W, height }, space - height);
      if (topBand.length > before) {
        edge = { pageIndex: region.pageIndex, x: centerX(area), top: area.y };
      }
      space -= height;
      next = space > EPSILON ? pieces.next() : NO_MORE;
    }
    if (space > EPSILON) {
      place(topBand, 'filler-top', 0, edge.pageIndex, { x: edge.x - W / 2, y: edge.top - space, width: W, height: space }, 0);
    }
  }
  if (last && H - bottom > EPSILON) {
    const pieces = flattenRegions(around?.after ?? [], false);
    let edge = { pageIndex: last.pageIndex, x: centerX(last.area), end: last.area.y + last.area.height };
    let used = bottom; // slide y of the first empty row below the content shown so far
    let next = pieces.next();
    const takeBelow = (pageIndex: number, x: number, end: number, kind: ContentKind, regionIndex: number): void => {
      const before = bottomBand.length;
      place(bottomBand, kind, regionIndex, pageIndex, { x: x - W / 2, y: end, width: W, height: H - used }, used);
      const piece = bottomBand[before];
      if (piece) {
        used = piece.dest.y + piece.dest.height;
        edge = { pageIndex, x, end: piece.source.y + piece.source.height };
      }
    };
    if (!next.done && next.value.region.pageIndex === last.pageIndex && next.value.region.firstSystem === last.lastSystem + 1) {
      takeBelow(last.pageIndex, centerX(last.area), last.area.y + last.area.height, 'neighbor-bottom', next.value.regionIndex);
      next = H - used > EPSILON ? pieces.next() : NO_MORE;
    }
    while (!next.done && H - used > EPSILON) {
      const { region, regionIndex } = next.value;
      const height = Math.min(region.area.height, H - used);
      const area = { ...region.area, height };
      const before = bottomBand.length;
      place(bottomBand, 'neighbor-bottom', regionIndex, region.pageIndex, { x: centerX(area) - W / 2, y: area.y, width: W, height }, used);
      if (bottomBand.length > before) {
        edge = { pageIndex: region.pageIndex, x: centerX(area), end: area.y + height };
      }
      used += height;
      next = H - used > EPSILON ? pieces.next() : NO_MORE;
    }
    if (H - used > EPSILON) {
      place(bottomBand, 'filler-bottom', regions.length - 1, edge.pageIndex, { x: edge.x - W / 2, y: edge.end, width: W, height: H - used }, used);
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

/** SLD-038: the height, in slide units, of the picture of a slide shown at `scale` in a stage `stageHeight` high. */
export function pictureHeight(plan: SlidePlan, stageHeight: number, scale: number): number {
  return scale > 0 ? Math.max(plan.height, stageHeight / scale) : plan.height;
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
