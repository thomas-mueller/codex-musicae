/**
 * core/aspect-ratio — the slide aspect ratio. Requirements: SLD-014, SLD-016 (orientation).
 * Aspect ratio r = width / height. A LOWER value means a TALLER slide ("show more"), a HIGHER value a wider one ("show less").
 */

const DECIMAL_BASE = 10;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface InitialRatioConfig {
  readonly min: number;
  readonly max: number;
  readonly roundDecimals: number;
}

export type Orientation = 'portrait' | 'landscape';

/** width / height rounded to `roundDecimals` decimals, clamped to [min, max]. */
export function initialAspectRatio(
  viewportWidth: number,
  viewportHeight: number,
  config: InitialRatioConfig,
): number {
  const factor = DECIMAL_BASE ** config.roundDecimals;
  return clamp(Math.round((viewportWidth / viewportHeight) * factor) / factor, config.min, config.max);
}

/** 'landscape' if width >= height, else 'portrait'. */
export function orientationOf(width: number, height: number): Orientation {
  return width >= height ? 'landscape' : 'portrait';
}
