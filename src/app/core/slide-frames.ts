/**
 * core/slide-frames — the rectangles that mark the slides on the pages. Requirements: ORG-052, ORG-053, ORG-054, ORG-055.
 * All geometry in page display space (PDF points).
 */
import type { Rect } from './geometry';
import type { SlidePlan } from './slides';

/** The corners a number may take, in the order they are tried. */
const CORNERS = ['topRight', 'topLeft', 'bottomRight', 'bottomLeft'] as const;
type FrameCorner = (typeof CORNERS)[number];

export interface SlideFrame {
  readonly rect: Rect;
  /** The slides that show this area, counted from 1 as annotation mode counts them. */
  readonly slides: readonly number[];
  /** Indexes into the line colors and styles. */
  readonly color: number;
  readonly style: number;
  /** The slide continues above or below in another rectangle. */
  readonly thinTop: boolean;
  readonly thinBottom: boolean;
  /** Where the number is written, inside the rectangle. */
  readonly corner: FrameCorner;
}

export interface NumberStyle {
  /** Font size of a number in page points. */
  readonly sizePt: number;
  /** Width of a character in em of the number font. */
  readonly advanceEm: number;
  /** Space between a number and the edges of its rectangle. */
  readonly insetPt: number;
}

export interface FrameStyle extends NumberStyle {
  readonly colors: number;
  readonly styles: number;
  readonly separator: string;
  /** Rectangles whose edges differ by no more than this show the same area. */
  readonly sameAreaPt: number;
}

type Frame = Omit<SlideFrame, 'corner' | 'slides'> & { readonly slides: number[] };

/** The box a number `text` takes in `corner` of `rect`. */
export function numberBox(rect: Rect, text: string, corner: FrameCorner, style: NumberStyle): Rect {
  const width = text.length * style.advanceEm * style.sizePt;
  const height = style.sizePt;
  const right = corner === 'topRight' || corner === 'bottomRight';
  const bottom = corner === 'bottomRight' || corner === 'bottomLeft';
  return {
    x: right ? rect.x + rect.width - style.insetPt - width : rect.x + style.insetPt,
    y: bottom ? rect.y + rect.height - style.insetPt - height : rect.y + style.insetPt,
    width,
    height,
  };
}

const sameArea = (a: Rect, b: Rect, tolerance: number): boolean =>
  Math.abs(a.x - b.x) <= tolerance &&
  Math.abs(a.y - b.y) <= tolerance &&
  Math.abs(a.x + a.width - b.x - b.width) <= tolerance &&
  Math.abs(a.y + a.height - b.y - b.height) <= tolerance;

const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const holdsCornerOf = (box: Rect, { x, y, width, height }: Rect): boolean =>
  [x, x + width].some((cx) => [y, y + height].some((cy) => cx >= box.x && cx <= box.x + box.width && cy >= box.y && cy <= box.y + box.height));

/** ORG-055: the first corner where the number meets no other number and no corner of another rectangle; else top right. */
function placeNumbers(frames: readonly Frame[], style: FrameStyle): SlideFrame[] {
  const taken: Rect[] = [];
  return frames.map((frame) => {
    const text = frame.slides.join(style.separator);
    const free = (corner: FrameCorner): boolean => {
      const box = numberBox(frame.rect, text, corner, style);
      // with the space around it: a corner on the edge next to a number would look like its own
      const around = { x: box.x - style.insetPt, y: box.y - style.insetPt, width: box.width + 2 * style.insetPt, height: box.height + 2 * style.insetPt };
      return !taken.some((other) => overlap(box, other)) && !frames.some((other) => other !== frame && holdsCornerOf(around, other.rect));
    };
    const corner = CORNERS.find(free) ?? CORNERS[0];
    taken.push(numberBox(frame.rect, text, corner, style));
    return { ...frame, corner };
  });
}

/**
 * ORG-052..ORG-055: the rectangles of every page, in the order of the slides. A rectangle is the area of a region, the
 * systems the slide is made of: neither the filler around them nor what continues beside them.
 */
export function slideFrames(slides: readonly SlidePlan[], pageCount: number, style: FrameStyle): SlideFrame[][] {
  const byPage: Frame[][] = Array.from({ length: pageCount }, () => []);
  slides.forEach((plan, index) => {
    plan.regions.forEach(({ pageIndex, area }, k) => {
      const frames = byPage[pageIndex];
      if (!frames) {
        return;
      }
      const number = index + 1;
      const same = frames.find((frame) => sameArea(frame.rect, area, style.sameAreaPt));
      if (same) {
        if (!same.slides.includes(number)) {
          same.slides.push(number);
        }
        return;
      }
      frames.push({
        rect: area,
        slides: [number],
        color: index % style.colors,
        style: index % style.styles,
        thinTop: k > 0,
        thinBottom: k < plan.regions.length - 1,
      });
    });
  });
  return byPage.map((frames) => placeNumbers(frames, style));
}
