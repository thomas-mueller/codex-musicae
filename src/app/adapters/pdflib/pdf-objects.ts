import { PDFArray, PDFDict, PDFHexString, PDFName, PDFNumber, PDFString } from 'pdf-lib';
import type { PDFObject } from 'pdf-lib';

import { TUNABLES } from '../../../config/tunables';

const PDF = TUNABLES.pdfWriter;
const HEX_PREFIX_LENGTH = 1;

export const name = (n: string): PDFName => PDFName.of(n);

/** Fixed-point text without exponent notation, for content streams. */
export function fixed(value: number): string {
  return String(Number(value.toFixed(PDF.numberDecimals)));
}

/** Rounds to the writer's precision; used for numbers stored as PDF objects. */
export function rounded(value: number): number {
  return Number(value.toFixed(PDF.numberDecimals));
}

export function textOf(object: PDFObject | undefined): string | null {
  return object instanceof PDFString || object instanceof PDFHexString ? object.decodeText() : null;
}

export function numberOf(object: PDFObject | undefined): number | null {
  return object instanceof PDFNumber ? object.asNumber() : null;
}

/** All numbers of an array, skipping anything that is not a number. */
export function numbersOf(array: PDFArray | undefined): number[] {
  const out: number[] = [];
  for (let i = 0; array && i < array.size(); i++) {
    const n = numberOf(array.lookup(i));
    if (n !== null) {
      out.push(n);
    }
  }
  return out;
}

export function dictOf(parent: PDFDict, key: string): PDFDict | undefined {
  return parent.lookupMaybe(name(key), PDFDict);
}

export function arrayOf(parent: PDFDict, key: string): PDFArray | undefined {
  return parent.lookupMaybe(name(key), PDFArray);
}

/** '#RRGGBB' as the three components of an RGB color array, 0..1. */
export function rgbOf(hex: string): [number, number, number] {
  const digits = hex.slice(HEX_PREFIX_LENGTH);
  const channel = (i: number): number =>
    parseInt(digits.slice(i * PDF.hexDigitsPerChannel, (i + 1) * PDF.hexDigitsPerChannel), PDF.hexRadix) / PDF.colorByteMax;
  return [channel(0), channel(1), channel(2)];
}

function hexByte(unit: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, unit)) * PDF.colorByteMax);
  return byte.toString(PDF.hexRadix).padStart(PDF.hexDigitsPerChannel, '0');
}

/** `/C` with 1 (gray), 3 (RGB) or 4 (CMYK) components to '#RRGGBB'; anything else is the default ink color. */
export function colorOf(components: readonly number[]): string {
  const [a = 0, b = 0, c = 0, k = 0] = components;
  switch (components.length) {
    case PDF.grayComponents:
      return `#${hexByte(a).repeat(PDF.rgbComponents)}`;
    case PDF.rgbComponents:
      return `#${hexByte(a)}${hexByte(b)}${hexByte(c)}`;
    case PDF.cmykComponents:
      return `#${hexByte((1 - a) * (1 - k))}${hexByte((1 - b) * (1 - k))}${hexByte((1 - c) * (1 - k))}`;
    default:
      return PDF.defaultInkColor;
  }
}
