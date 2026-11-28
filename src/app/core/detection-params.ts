/**
 * core/detection-params — the technical detection parameters and what follows from the resolution.
 * Requirements: DET-031, DET-032, DET-033.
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
