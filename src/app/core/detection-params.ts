/**
 * core/detection-params — the technical detection parameters and what follows from the resolution.
 * Requirements: DET-025, DET-030, DET-031, DET-032, DET-033.
 */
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

/** What a value of the parameter popup may be: from `min` to `max` on multiples of `step`. */
interface ParamRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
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

/**
 * DET-030: `params` with one value changed: moved to the nearest multiple of the step and into the range. The partner limit
 * follows, so that a minimum never exceeds its maximum. A value that is no finite number changes nothing.
 */
export function withDetectionParam(params: DetectionParams, key: DetectionParamKey, value: number, limits: ParamLimits): DetectionParams {
  if (!Number.isFinite(value)) {
    return params;
  }
  const { min, max, step } = rangeOf(key, limits);
  const stepped = Math.round(Math.round(value / step) * step * PRECISION) / PRECISION;
  const next = { ...params, [key]: Math.min(max, Math.max(min, stepped)) };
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

