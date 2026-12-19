// @vitest-environment node
import { HELVETICA_ADVANCES } from '../../config/helvetica-widths';
import { STAMP_GLYPHS } from '../../config/stamp-glyphs';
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
});
