import { HELVETICA_ADVANCES } from './helvetica-widths';
import { STAMP_GLYPHS, STAMP_GLYPH_UNITS } from './stamp-glyphs';
import { TUNABLES } from './tunables';

/** The box [left, bottom, right, top] of a stamp in ems, y up, and what fills it: an outline in ems or a line of text. */
type StampShapeData = { readonly box: readonly [number, number, number, number] } & ({ readonly path: string } | { readonly text: string; readonly italic: boolean });

const NUMBERS = /-?\d+(\.\d+)?/g;

function shapeOf(symbol: { readonly glyph?: string; readonly text?: string; readonly italic?: boolean }): StampShapeData {
  if (symbol.text !== undefined) {
    const advance = Array.from(symbol.text).reduce((sum, character) => sum + (HELVETICA_ADVANCES[character] ?? 0), 0);
    const { descent, ascent } = TUNABLES.stamps.textBox;
    // the oblique Helvetica has the widths of the upright one
    return { text: symbol.text, italic: symbol.italic === true, box: [0, -descent, advance / TUNABLES.textNote.unitsPerSize, ascent] };
  }
  const glyph = STAMP_GLYPHS[symbol.glyph ?? ''];
  const [left = 0, bottom = 0, right = 0, top = 0] = (glyph?.box ?? []).map((v) => v / STAMP_GLYPH_UNITS);
  const path = (glyph?.path ?? '').replace(NUMBERS, (value) => String(Number(value) / STAMP_GLYPH_UNITS));
  return { path, box: [left, bottom, right, top] };
}

/** ANN-048: every stamp of `T:stamps.symbols` by its id; the same shape for the screen, the menus and the PDF. */
export const STAMP_SHAPES: Readonly<Record<string, StampShapeData>> = Object.fromEntries(
  TUNABLES.stamps.symbols.map((symbol) => [symbol.id, shapeOf(symbol)]),
);
