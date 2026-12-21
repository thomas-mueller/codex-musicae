import { HELVETICA_ADVANCES } from './helvetica-widths';
import { STAMP_GLYPHS, STAMP_GLYPH_UNITS } from './stamp-glyphs';
import { TUNABLES } from './tunables';

/** The box [left, bottom, right, top] of a stamp in ems, y up, and what fills it: an outline in ems or a line of text. */
type StampShapeData = { readonly box: readonly [number, number, number, number] } & ({ readonly path: string } | { readonly text: string; readonly italic: boolean; readonly textRight?: number; readonly accidental?: string });

const NUMBERS = /-?\d+(\.\d+)?/g;

/** The outline of a sharp or flat in ems, scaled, raised and moved to `x`; with its box [left, bottom, right, top]. */
function accidentalAt(kind: 'sharp' | 'flat', x: number): { readonly path: string; readonly box: readonly number[] } {
  const { scale, rise } = TUNABLES.stamps.accidentals;
  const glyph = STAMP_GLYPHS[TUNABLES.stamps.accidentals[kind]];
  const [left = 0, bottom = 0, right = 0, top = 0] = (glyph?.box ?? []).map((v) => (v / STAMP_GLYPH_UNITS) * scale);
  const dx = x - left;
  const path = (glyph?.path ?? '').replace(/([MLCZ])([^MLCZ]*)/g, (_, op: string, numbers: string) => {
    const values = (numbers.match(NUMBERS) ?? []).map((value, i) => {
      const em = (Number(value) / STAMP_GLYPH_UNITS) * scale;
      return String(i % 2 === 0 ? em + dx : em + rise);
    });
    return op + values.join(' ');
  });
  return { path, box: [left + dx, bottom + rise, right + dx, top + rise] };
}

function shapeOf(symbol: { readonly glyph?: string; readonly text?: string; readonly italic?: boolean; readonly accidental?: 'sharp' | 'flat' }): StampShapeData {
  if (symbol.text !== undefined) {
    const advance = Array.from(symbol.text).reduce((sum, character) => sum + (HELVETICA_ADVANCES[character] ?? 0), 0);
    const { descent, ascent } = TUNABLES.stamps.textBox;
    // the oblique Helvetica has the widths of the upright one
    const textRight = advance / TUNABLES.textNote.unitsPerSize;
    if (symbol.accidental !== undefined) {
      const accidental = accidentalAt(symbol.accidental, textRight + TUNABLES.stamps.accidentals.gap);
      const [, bottom = 0, right = 0, top = 0] = accidental.box;
      return { text: symbol.text, italic: false, textRight, accidental: accidental.path, box: [0, Math.min(-descent, bottom), right, Math.max(ascent, top)] };
    }
    return { text: symbol.text, italic: symbol.italic === true, box: [0, -descent, textRight, ascent] };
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
