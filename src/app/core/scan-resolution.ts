/**
 * core/scan-resolution — detection at the resolution of a page's own scan, where that is close to the resolution asked for, so
 * that nothing is resampled. Requirements: DET-036.
 */
import type { Rect, Size } from './geometry';
import type { ConnectedComponent } from './system-selection';

/** The one picture a page consists of: its own pixels and where it lies on the page (display space, upright). */
export interface PageScan {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly rect: Rect;
}

export interface ScanRules {
  /** How far the scan's resolution may be from the one asked for, as a share of it. */
  readonly tolerance: number;
  /** The least share of the page's width, and of its height, the picture covers to count as the page's scan. */
  readonly minPageCoverage: number;
  /** How far the horizontal and vertical resolution of a scan may differ, as a share. */
  readonly squareTolerance: number;
  /** How far a picture may reach beyond the width of its page, as a share of it, and still be found by the first look. */
  readonly maxPageOverhang: number;
}

/** The pixel widths of the pictures a page lists, as the file describes them; null where the list cannot answer for the page. */
export type PageImageWidths = readonly number[] | null;

/** How to render a page so that every pixel of its scan is one pixel of the bitmap. */
interface ScanRender {
  /** Bitmap pixels per page point, across and down: those of the scan. */
  readonly scaleX: number;
  readonly scaleY: number;
  /** The page, begun up to one bitmap pixel before its edge so that the scan starts on a whole pixel. Display space. */
  readonly region: Rect;
  /** The resolution of the scan across, in dots per inch of the page. */
  readonly dpi: number;
}

/** What floating-point arithmetic may add to a whole number of pixels. */
const PIXEL_EPSILON = 1e-6;

const wholeAtOrAbove = (pixels: number): number => Math.ceil(pixels - PIXEL_EPSILON);

/**
 * DET-036: the first look, made before a page's content is read (which decodes its pictures): false where none of the listed
 * pictures can be a scan close to `wantedDpi`. A picture's resolution is unknown without its place on the page; spread over
 * the page's width it has the lowest value a picture inside the page can have, and one that covers the least share allowed
 * has that value divided by the share. True where the list cannot answer.
 */
export function mayHaveScanNear(widths: PageImageWidths, pageWidth: number, wantedDpi: number, rules: ScanRules, pointsPerInch: number): boolean {
  const lowest = (1 - rules.tolerance) * wantedDpi * rules.minPageCoverage;
  const highest = (1 + rules.tolerance) * wantedDpi * (1 + rules.maxPageOverhang);
  return (
    widths === null ||
    widths.some((widthPx) => {
      const spreadDpi = (widthPx / pageWidth) * pointsPerInch;
      return spreadDpi >= lowest - PIXEL_EPSILON && spreadDpi <= highest + PIXEL_EPSILON;
    })
  );
}

/**
 * DET-036: how to render `page` from its scan's own pixels, or null where that rule does not apply: the picture covers too
 * little of the page, its pixels are not square, its resolution is further than the tolerance from `wantedDpi`, or the
 * bitmap would have more than `maxPixels`.
 */
export function scanRender(scan: PageScan, page: Size, wantedDpi: number, rules: ScanRules, maxPixels: number, pointsPerInch: number): ScanRender | null {
  const { rect, widthPx, heightPx } = scan;
  if (!(rect.width > 0 && rect.height > 0 && widthPx > 0 && heightPx > 0)) {
    return null;
  }
  if (rect.width < rules.minPageCoverage * page.width || rect.height < rules.minPageCoverage * page.height) {
    return null;
  }
  const scaleX = widthPx / rect.width;
  const scaleY = heightPx / rect.height;
  const dpi = scaleX * pointsPerInch;
  if (Math.abs(scaleX / scaleY - 1) > rules.squareTolerance || Math.abs(dpi - wantedDpi) > rules.tolerance * wantedDpi + PIXEL_EPSILON) {
    return null;
  }
  const x = rect.x - wholeAtOrAbove(rect.x * scaleX) / scaleX;
  const y = rect.y - wholeAtOrAbove(rect.y * scaleY) / scaleY;
  const region = { x, y, width: page.width - x, height: page.height - y };
  const pixels = wholeAtOrAbove(region.width * scaleX) * wholeAtOrAbove(region.height * scaleY);
  return pixels > maxPixels ? null : { scaleX, scaleY, region, dpi };
}

/**
 * The components of a bitmap rendered as `render` says, moved to the pixels of the page itself (its top left corner at 0),
 * with the size the page has in those pixels: what selection and the kept boxes expect.
 */
export function inPagePixels(components: readonly ConnectedComponent[], render: ScanRender, page: Size): { readonly components: ConnectedComponent[] } & Size {
  const dx = render.region.x * render.scaleX;
  const dy = render.region.y * render.scaleY;
  return {
    width: page.width * render.scaleX,
    height: page.height * render.scaleY,
    components: components.map(({ area, rect }) => ({ area, rect: { ...rect, x: rect.x + dx, y: rect.y + dy } })),
  };
}
