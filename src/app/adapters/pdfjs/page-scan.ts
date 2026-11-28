import type { PageScan } from '../../core/scan-resolution';

/** The part of a pdf.js operator list the search reads: what is drawn, in order, with its arguments. */
export interface OperatorList {
  readonly fnArray: readonly number[];
  readonly argsArray: readonly unknown[];
}

/** A pdf.js matrix [a, b, c, d, e, f]. */
type Matrix = readonly [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
/** Every operator that paints a picture or a stencil, of whatever kind. */
const PAINTS_PICTURE = /^paint\w*(Image|ImageMask)/;
/** Rotation or shear below this counts as none. */
const UPRIGHT_EPSILON = 1e-6;

function multiply([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix {
  return [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
}

function pixelsOf(name: string, args: unknown): { widthPx: number; heightPx: number } | null {
  // an image: [object id, width, height]; a stencil: [{ width, height }]
  const list = args as readonly unknown[];
  const stencil = list[0] as { width?: unknown; height?: unknown } | undefined;
  const [widthPx, heightPx] = name === 'paintImageXObject' ? [list[1], list[2]] : name === 'paintImageMaskXObject' ? [stencil?.width, stencil?.height] : [];
  return typeof widthPx === 'number' && typeof heightPx === 'number' ? { widthPx, heightPx } : null;
}

/**
 * DET-036: the one picture a page consists of, or null: no picture or more than one, one that is turned, mirrored or sheared,
 * or one of a kind whose own pixel size is not known. `view` is the page box in user space and `pageWidth` the width of the
 * page as displayed; `ops` is pdf.js's table of operator numbers. Only for pages that are not rotated.
 */
export function findPageScan(
  list: OperatorList,
  ops: Readonly<Record<string, number>>,
  view: readonly [number, number, number, number],
  pageWidth: number,
): PageScan | null {
  const names = new Map(Object.entries(ops).map(([name, op]) => [op, name]));
  let matrix = IDENTITY;
  const saved: Matrix[] = [];
  const pictures: { name: string; args: unknown; matrix: Matrix }[] = [];
  list.fnArray.forEach((op, i) => {
    const name = names.get(op) ?? '';
    const args = list.argsArray[i];
    if (name === 'save') {
      saved.push(matrix);
    } else if (name === 'restore' || name === 'paintFormXObjectEnd') {
      matrix = saved.pop() ?? matrix;
    } else if (name === 'transform') {
      matrix = multiply(matrix, args as Matrix);
    } else if (name === 'paintFormXObjectBegin') {
      saved.push(matrix);
      const own = (args as readonly unknown[] | null)?.[0] as Matrix | null | undefined;
      matrix = own ? multiply(matrix, own) : matrix;
    } else if (PAINTS_PICTURE.test(name)) {
      pictures.push({ name, args, matrix });
    }
  });
  const [picture, another] = pictures;
  if (picture === undefined || another !== undefined) {
    return null;
  }
  const [a, b, c, d, e, f] = picture.matrix;
  const pixels = pixelsOf(picture.name, picture.args);
  if (pixels === null || Math.abs(b) > UPRIGHT_EPSILON || Math.abs(c) > UPRIGHT_EPSILON || a <= 0 || d <= 0) {
    return null;
  }
  // a picture fills the unit square of its matrix; display space has its origin at the top left of the page box
  const [left, , right, top] = view;
  const unit = pageWidth / (right - left);
  return { ...pixels, rect: { x: (e - left) * unit, y: (top - f - d) * unit, width: a * unit, height: d * unit } };
}
