// @vitest-environment node
import { HELVETICA_ADVANCES } from '../../config/helvetica-widths';
import { STAMP_GLYPHS } from '../../config/stamp-glyphs';
import { STAMP_SHAPES } from '../../config/stamp-shapes';
import { TUNABLES } from '../../config/tunables';

describe('stamp symbols', () => {
  it('ANN-048 every glyph of the list is in the outline table and every text uses characters of Helvetica', () => {
    for (const symbol of TUNABLES.stamps.symbols as ReadonlyArray<{ id: string; glyph?: string; text?: string }>) {
      if (symbol.glyph !== undefined) {
        expect(STAMP_GLYPHS[symbol.glyph], symbol.id).toBeDefined();
      } else {
        expect(Array.from(symbol.text ?? '').every((character) => HELVETICA_ADVANCES[character] !== undefined), symbol.id).toBe(true);
      }
    }
  });

  it('ANN-058 a note name with a sharp or flat is its letters and the outline of the symbol after them, inside the box', () => {
    const altered = TUNABLES.stamps.symbols.filter((symbol) => 'accidental' in symbol);
    expect(altered.map((symbol) => symbol.id)).toEqual(expect.arrayContaining(['name-en-C-sharp', 'name-en-B-flat', 'name-fr-re-flat', 'name-fr-fa-sharp']));
    for (const { id } of altered) {
      const shape = STAMP_SHAPES[id]!;
      expect(shape, id).toMatchObject({ text: expect.any(String), accidental: expect.stringMatching(/^M/) });
      if (!('text' in shape)) {
        continue;
      }
      const [left, bottom, right, top] = shape.box;
      expect(shape.textRight, id).toBeGreaterThan(left);
      expect(right, id).toBeGreaterThan(shape.textRight! + TUNABLES.stamps.accidentals.gap);
      const numbers = shape.accidental!.match(/-?\d+(\.\d+)?/g)!.map(Number);
      numbers.forEach((value, i) => {
        const [low, high] = i % 2 === 0 ? [shape.textRight!, right] : [bottom, top];
        expect(value, id).toBeGreaterThanOrEqual(low - 1e-6);
        expect(value, id).toBeLessThanOrEqual(high + 1e-6);
      });
    }
  });

  it('ANN-058 the French altered names keep the ids that earlier files wrote', () => {
    const ids = TUNABLES.stamps.symbols.map((symbol) => symbol.id);
    expect(ids).toEqual(expect.arrayContaining(['name-fr-do-sharp', 'name-fr-re-flat', 'name-fr-re-sharp', 'name-fr-mi-flat', 'name-fr-fa-sharp', 'name-fr-sol-flat', 'name-fr-sol-sharp', 'name-fr-la-flat', 'name-fr-si-flat']));
  });
});
