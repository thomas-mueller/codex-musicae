/**
 * core/scan-resolution — detection at the resolution of a page's own scan, where that is close to the resolution asked for, so
 * that nothing is resampled. Requirements: DET-036, DET-037.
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
  /** The most pixels a scan may have in the file to be detected from its pixels. */
  readonly maxScanPixels: number;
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
 * DET-036, DET-037: the first look, made before a page's content is read (which decodes its pictures): false where every
 * listed picture is too coarse to be a scan to detect from, or too large. A picture's resolution is unknown without its place
 * on the page; spread over the page's width it has the lowest value a picture inside the page can have, and one that covers
 * the least share allowed has that value divided by the share. Its height is not listed: the size is judged as if it had the
 * proportions of the page. True where the list cannot answer.
 */
export function mayHaveScan(widths: PageImageWidths, page: Size, wantedDpi: number, rules: ScanRules, pointsPerInch: number): boolean {
  const lowest = (1 - rules.tolerance) * wantedDpi * rules.minPageCoverage;
  return (
    widths === null ||
    widths.some(
      (widthPx) => (widthPx / page.width) * pointsPerInch >= lowest - PIXEL_EPSILON && widthPx * ((widthPx * page.height) / page.width) <= rules.maxScanPixels,
    )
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

/** Where a bitmap of a scan's pixels lies on the page, and how it is detected. */
interface ScanPixelsPlan {
  /** Pixels of the detected bitmap per page point, across and down. */
  readonly scaleX: number;
  readonly scaleY: number;
  /** The part of the page the bitmap covers: the place of the scan, in display space. */
  readonly region: Rect;
  /** The size the pixels are reduced to by area averaging; absent: they are detected as they are. */
  readonly target?: Size;
  /** The resolution of the scan where its own pixels are detected, else the one it is reduced to. */
  readonly dpi: number;
}

/**
 * DET-037: how to detect from the pixels of a page that is nothing but its scan. Within the tolerance of `wantedDpi` they stay
 * as they are (DET-036); a finer scan is reduced once, to `reducedScale` pixels per point. Null where the pixels are not used:
 * the picture covers too little of the page or reaches more than one of its pixels beyond it, it is coarser than the
 * tolerance allows, the scan has more than `maxScanPixels`, or it would stay as it is and has more than `maxBitmapPixels`. `scan` describes the pixels there are,
 * which are fewer than the file's where pdf.js reduced the picture.
 */
export function scanPixelsPlan(
  scan: PageScan, page: Size, wantedDpi: number, reducedScale: number, rules: ScanRules, maxBitmapPixels: number, pointsPerInch: number,
): ScanPixelsPlan | null {
  const { rect, widthPx, heightPx } = scan;
  if (!(rect.width > 0 && rect.height > 0 && widthPx > 0 && heightPx > 0) || widthPx * heightPx > rules.maxScanPixels) {
    return null;
  }
  if (rect.width < rules.minPageCoverage * page.width || rect.height < rules.minPageCoverage * page.height) {
    return null;
  }
  const scaleX = widthPx / rect.width;
  const scaleY = heightPx / rect.height;
  const beyondX = Math.max(-rect.x, rect.x + rect.width - page.width) * scaleX;
  const beyondY = Math.max(-rect.y, rect.y + rect.height - page.height) * scaleY;
  if (Math.max(beyondX, beyondY) > 1 + PIXEL_EPSILON) {
    return null;
  }
  const dpi = scaleX * pointsPerInch;
  const allowed = rules.tolerance * wantedDpi + PIXEL_EPSILON;
  if (dpi < wantedDpi - allowed) {
    return null;
  }
  if (dpi <= wantedDpi + allowed) {
    const asIs = Math.abs(scaleX / scaleY - 1) <= rules.squareTolerance && widthPx * heightPx <= maxBitmapPixels;
    return asIs ? { scaleX, scaleY, region: rect, dpi } : null;
  }
  const target = { width: Math.max(1, Math.round(rect.width * reducedScale)), height: Math.max(1, Math.round(rect.height * reducedScale)) };
  return { scaleX: target.width / rect.width, scaleY: target.height / rect.height, region: rect, target, dpi: reducedScale * pointsPerInch };
}

/**
 * The components of a bitmap rendered as `render` says, moved to the pixels of the page itself (its top left corner at 0),
 * with the size the page has in those pixels: what selection and the kept boxes expect.
 */
export function inPagePixels(components: readonly ConnectedComponent[], render: Pick<ScanRender, 'scaleX' | 'scaleY' | 'region'>, page: Size): { readonly components: ConnectedComponent[] } & Size {
  const dx = render.region.x * render.scaleX;
  const dy = render.region.y * render.scaleY;
  return {
    width: page.width * render.scaleX,
    height: page.height * render.scaleY,
    components: components.map(({ area, rect }) => ({ area, rect: { ...rect, x: rect.x + dx, y: rect.y + dy } })),
  };
}
