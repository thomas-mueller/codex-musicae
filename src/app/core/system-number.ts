/**
 * core/system-number — weight and size of the number written on a system in organization mode.
 * Requirements: ORG-030, ORG-031.
 */
import type { Size } from './geometry';

/** A system with width / height `aspect` gets `weight`. */
interface WeightPoint {
  readonly aspect: number;
  readonly weight: number;
}

export interface WeightMapping {
  readonly narrow: WeightPoint;
  readonly wide: WeightPoint;
}

export interface NumberSizeStyle {
  /** Share of the system height that the digits cover when the number fits (the V1 size). */
  readonly heightRatio: number;
  /** Height and width of a digit in em of the label font. */
  readonly digitEm: number;
  readonly advanceEm: number;
  /** The smallest font size in CSS px. */
  readonly minPx: number;
}

/**
 * ORG-030: by the shape of the system's own box, the wider and flatter the bolder: linear between the two points of the
 * mapping, constant beyond them, a whole number.
 */
export function numberFontWeight(box: Size, { narrow, wide }: WeightMapping): number {
  const aspect = box.height > 0 ? box.width / box.height : wide.aspect;
  const share = Math.min(1, Math.max(0, (aspect - narrow.aspect) / (wide.aspect - narrow.aspect)));
  return Math.round(narrow.weight + share * (wide.weight - narrow.weight));
}

/**
 * ORG-031: the font size in CSS px of a number of `digits` digits on a system `box` (page units) shown at `scale`: the size
 * by the system height, reduced when the number would be wider than the system, never under the floor.
 */
export function numberFontSize(box: Size, scale: number, digits: number, style: NumberSizeStyle): number {
  const byHeight = (style.heightRatio * box.height * scale) / style.digitEm;
  const byWidth = (box.width * scale) / (digits * style.advanceEm);
  return Math.max(style.minPx, Math.min(byHeight, byWidth));
}
