/**
 * core/view — zoom, pan and page-layout math. Requirements: ORG-004, ORG-058, NAV-013, NAV-015.
 * Units: CSS pixels unless stated otherwise.
 */
import type { Point, Rect, Size } from './geometry';

/** Scale that fits `content` into `viewport`: 'contain' = min(vw/cw, vh/ch); 'width' = vw/cw. */
export function fitScale(_content: Size, _viewport: Size, _mode: 'contain' | 'width'): number {
  return _mode === 'width' ? _viewport.width / _content.width : Math.min(_viewport.width / _content.width, _viewport.height / _content.height);
}

export interface ZoomLimits {
  readonly min: number;
  readonly max: number;
}

/**
 * Organization mode (ORG-058): zoom is relative to the fit-width scale.
 * min = min(1, fitScale(page,'contain') / fitScale(page,'width')) (fit-page), max = maxZoom.
 */
export function orgZoomLimits(_page: Size, _viewport: Size, _maxZoom: number): ZoomLimits {
  return { min: Math.min(1, fitScale(_page, _viewport, 'contain') / fitScale(_page, _viewport, 'width')), max: _maxZoom };
}

/** ORG-058: `limits` widened so that `low` and `high` are inside them. */
export function widenLimits(_limits: ZoomLimits, _low: number, _high: number): ZoomLimits {
  return { min: Math.min(_limits.min, _low), max: Math.max(_limits.max, _high) };
}

const PERCENT = 100;

/** ORG-058: the display scale (CSS px per PDF point) that shows a page at `percent` of its real size. */
export function scaleOfPercent(_percent: number, _cssPxPerPt: number): number {
  return (_percent / PERCENT) * _cssPxPerPt;
}

/** ORG-058: the display scale as a percentage of the real size, rounded. */
export function percentOfScale(_scale: number, _cssPxPerPt: number): number {
  return Math.round((_scale / _cssPxPerPt) * PERCENT);
}

/** New scroll offset after zooming from oldZoom to newZoom keeping the content point under `anchor` fixed:
 *  ((scroll + anchor) * newZoom / oldZoom) - anchor, per axis. Anchor is relative to the scroll viewport. */
export function scrollAfterZoom(_scroll: Point, _anchor: Point, _oldZoom: number, _newZoom: number): Point {
  const ratio = _newZoom / _oldZoom;
  return { x: (_scroll.x + _anchor.x) * ratio - _anchor.x, y: (_scroll.y + _anchor.y) * ratio - _anchor.y };
}

export interface PageLayout {
  readonly top: number;
  readonly height: number;
  readonly width: number;
}

/** Pages stacked vertically: page i has size pageSizes[i] * scale; top of page 0 is 0; `gap` between pages. */
export function layoutPages(_pageSizes: readonly Size[], _scale: number, _gap: number): PageLayout[] {
  const layout: PageLayout[] = [];
  let top = 0;
  for (const size of _pageSizes) {
    const height = size.height * _scale;
    layout.push({ top, height, width: size.width * _scale });
    top += height + _gap;
  }
  return layout;
}

/**
 * Index of the page "at" vertical offset y (ORG-004): each page owns its extent plus half the gap above and below;
 * y before the first page -> 0; after the last page -> last index; empty layout -> -1.
 * Page i owns [top - gap/2, top + height + gap/2).
 */
export function pageAtOffset(_layout: readonly PageLayout[], _y: number, _gap: number): number {
  if (_layout.length === 0) {
    return -1;
  }
  const index = _layout.findIndex((page) => _y < page.top + page.height + _gap / 2);
  return index === -1 ? _layout.length - 1 : index;
}

// ---------------------------------------------------------------- tiles (NFR-007)

/**
 * Tiles of at most `tileSize` x `tileSize` that cover the `visible` rectangle. Content space (px at the current zoom),
 * tile grid aligned to multiples of `tileSize` from (0, 0). Returns every grid cell whose intersection with `visible`
 * has positive area, each clipped to [0, content.width] x [0, content.height], ordered row by row (y, then x).
 * A visible rectangle that lies outside the content gives [].
 */
export function tilesCovering(_visible: Rect, _content: Size, _tileSize: number): Rect[] {
  const tiles: Rect[] = [];
  const columns = Math.ceil(_content.width / _tileSize);
  const rows = Math.ceil(_content.height / _tileSize);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x0 = column * _tileSize;
      const y0 = row * _tileSize;
      const x1 = Math.min(x0 + _tileSize, _content.width);
      const y1 = Math.min(y0 + _tileSize, _content.height);
      const overlapsX = Math.min(x1, _visible.x + _visible.width) > Math.max(x0, _visible.x);
      const overlapsY = Math.min(y1, _visible.y + _visible.height) > Math.max(y0, _visible.y);
      if (overlapsX && overlapsY) {
        tiles.push({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 });
      }
    }
  }
  return tiles;
}

/**
 * ORG-002: `tiles` ordered by their distance to `viewport` (0 where they touch it), nearest first; equal distances keep
 * their order. A margin page then renders the end that the scroll reaches first, whichever way it goes.
 */
export function nearestFirst(tiles: readonly Rect[], viewport: Rect): Rect[] {
  const gap = (from: number, size: number, viewFrom: number, viewSize: number): number => Math.max(from - (viewFrom + viewSize), viewFrom - (from + size), 0);
  const distance = (tile: Rect): number => Math.hypot(gap(tile.x, tile.width, viewport.x, viewport.width), gap(tile.y, tile.height, viewport.y, viewport.height));
  return tiles
    .map((tile) => ({ tile, distance: distance(tile) }))
    .sort((a, b) => a.distance - b.distance)
    .map(({ tile }) => tile);
}

/**
 * ORG-057: indices of the vertical spans seen in `view`, in their order: those whose middle lies in it, or, where the
 * view is too small for any middle, those it overlaps. Where it shows none at all: every span, the closest first.
 */
export function spansInView(
  spans: readonly { readonly top: number; readonly height: number }[],
  view: { readonly top: number; readonly height: number },
): number[] {
  const bottom = view.top + view.height;
  const where = (seen: (top: number, height: number) => boolean): number[] =>
    spans.flatMap(({ top, height }, i) => (seen(top, height) ? [i] : []));
  const middles = where((top, height) => top + height / 2 >= view.top && top + height / 2 <= bottom);
  const seen = middles.length > 0 ? middles : where((top, height) => top < bottom && top + height > view.top);
  if (seen.length > 0) {
    return seen;
  }
  const distance = (i: number): number => Math.max(spans[i]!.top - bottom, view.top - (spans[i]!.top + spans[i]!.height));
  return spans.map((_, i) => i).sort((a, b) => distance(a) - distance(b));
}
