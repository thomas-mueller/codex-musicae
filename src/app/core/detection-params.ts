/**
 * core/detection-params — the technical detection parameters and what follows from the resolution.
 * Requirements: DET-025, DET-030, DET-031, DET-032, DET-033, ORG-049.
 */
import type { Rect, Size } from './geometry';
import type { SelectionParams } from './system-selection';

/** DET-031: the size limits are fractions of the page (widths of its width, heights of its height), all inclusive. */
export interface DetectionParams {
  readonly minSystemWidth: number;
  readonly maxSystemWidth: number;
  readonly minSystemHeight: number;
  readonly maxSystemHeight: number;
  /** Resolution of the bitmap that detection works on, in dots per inch of the page. */
  readonly dpi: number;
}

/** The resolution at which `blockSize` (DET-033, bitmap pixels) is given. */
interface BlockReference {
  readonly dpi: number;
  readonly blockSize: number;
}

/** DET-008, DET-031: the limits of the system selection; the full-width ratio is no parameter (DET-033). */
export function selectionParamsFor(params: DetectionParams, fullWidthSystemRatio: number): SelectionParams {
  return {
    minSystemWidthRatio: params.minSystemWidth,
    fullWidthSystemRatio,
    maxSystemWidthRatio: params.maxSystemWidth,
    minSystemHeightRatio: params.minSystemHeight,
    maxSystemHeightRatio: params.maxSystemHeight,
  };
}

/** DET-003: bitmap pixels per PDF point. */
export function renderScaleFor(dpi: number, pointsPerInch: number): number {
  return dpi / pointsPerInch;
}

/**
 * DET-033: the neighbourhood of the adaptive threshold covers the same part of the page at every resolution: the reference
 * block size scaled by the dpi, rounded to the nearest odd number (a tie goes up), never below `minimum` (odd).
 */
export function adaptiveBlockSizeFor(dpi: number, reference: BlockReference, minimum: number): number {
  const exact = (reference.blockSize * dpi) / reference.dpi;
  return Math.max(minimum, 2 * Math.round((exact - 1) / 2) + 1);
}

/** What a value of the parameter popup may be: from `min` to `max` on multiples of `precision`. */
export interface ParamRange {
  readonly min: number;
  readonly max: number;
  /** What − and + change a value by; they go to its multiples. */
  readonly step: number;
  readonly precision: number;
}

export interface ParamLimits {
  readonly width: ParamRange;
  readonly height: ParamRange;
  readonly dpi: ParamRange;
}

export type DetectionParamKey = keyof DetectionParams;

/** The range that holds for one parameter. */
export function rangeOf(key: DetectionParamKey, limits: ParamLimits): ParamRange {
  if (key === 'dpi') {
    return limits.dpi;
  }
  return key === 'minSystemWidth' || key === 'maxSystemWidth' ? limits.width : limits.height;
}

/** The minimum and maximum that bound each other. */
const BOUNDS: ReadonlyArray<readonly [DetectionParamKey, DetectionParamKey]> = [
  ['minSystemWidth', 'maxSystemWidth'],
  ['minSystemHeight', 'maxSystemHeight'],
];

/** Removes what binary fractions add to a multiple of a decimal step. */
const PRECISION = 1e6;

const clamp = (value: number, { min, max }: ParamRange): number => Math.min(max, Math.max(min, value));
const trim = (value: number): number => Math.round(value * PRECISION) / PRECISION;

/** `value` rounded to the precision of the range and moved into it. */
export function roundToRange(value: number, range: ParamRange): number {
  return clamp(trim(Math.round(value / range.precision) * range.precision), range);
}

/** The next multiple of the step above (`direction` 1) or below (-1) `value`, moved into the range. */
export function nextStep(value: number, direction: 1 | -1, range: ParamRange): number {
  const position = trim(value / range.step);
  const multiple = direction === 1 ? Math.floor(position) + 1 : Math.ceil(position) - 1;
  return clamp(trim(multiple * range.step), range);
}

/**
 * DET-030: `params` with one value changed: rounded to the precision of its range and moved into it. The partner limit
 * follows, so that a minimum never exceeds its maximum. A value that is no finite number changes nothing.
 */
export function withDetectionParam(params: DetectionParams, key: DetectionParamKey, value: number, limits: ParamLimits): DetectionParams {
  if (!Number.isFinite(value)) {
    return params;
  }
  const next = { ...params, [key]: roundToRange(value, rangeOf(key, limits)) };
  for (const [lower, upper] of BOUNDS) {
    if (next[lower] > next[upper]) {
      next[key === lower ? upper : lower] = next[key];
    }
  }
  return next;
}

export function sameDetectionParams(a: DetectionParams, b: DetectionParams): boolean {
  return (
    a.minSystemWidth === b.minSystemWidth &&
    a.maxSystemWidth === b.maxSystemWidth &&
    a.minSystemHeight === b.minSystemHeight &&
    a.maxSystemHeight === b.maxSystemHeight &&
    a.dpi === b.dpi
  );
}

/** What a rerun covers: every page of the file, or one page. */
export type RerunScope = 'all' | 'page';

/**
 * DET-025: the values a rerun uses. A change made in the popup and not yet run wins. Without one, every page is run with the
 * file's set and a single page with the set that produced it: its own, else the file's.
 */
export function rerunParams(edit: DetectionParams | null, fileSet: DetectionParams, pageSet: DetectionParams | null, scope: RerunScope): DetectionParams {
  return edit ?? (scope === 'page' ? (pageSet ?? fileSet) : fileSet);
}


/** The largest and the smallest system the size limits allow, as rectangles on a page. */
interface ParamsPreview {
  readonly outer: Rect;
  readonly inner: Rect;
}

/**
 * ORG-049: the maximum and the minimum sizes as rectangles centered on `page`, in the units of `page`. Where only one of the
 * two minimums is 0, the inner rectangle reaches as far as the outer one in that direction, as for a minimum of 100 % cut
 * off at the maximum: what stays filled then shows the limits of the other direction only.
 */
export function paramsPreview(page: Size, params: DetectionParams): ParamsPreview {
  const centered = (widthRatio: number, heightRatio: number): Rect => {
    const width = widthRatio * page.width;
    const height = heightRatio * page.height;
    return { x: (page.width - width) / 2, y: (page.height - height) / 2, width, height };
  };
  return {
    outer: centered(params.maxSystemWidth, params.maxSystemHeight),
    inner: centered(
      params.minSystemWidth === 0 && params.minSystemHeight > 0 ? params.maxSystemWidth : params.minSystemWidth,
      params.minSystemHeight === 0 && params.minSystemWidth > 0 ? params.maxSystemHeight : params.minSystemHeight,
    ),
  };
}
