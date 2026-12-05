// @vitest-environment node
import { PDFDocument, StandardFonts } from 'pdf-lib';

import { HELVETICA_ADVANCES } from './helvetica-widths';
import { TEXT_METRICS } from './text-metrics';

/** Below this are control characters, which no text holds. */
const FIRST_PRINTABLE = 32;
const DELETE = 127;

describe('Helvetica widths', () => {
  it('SAV-018 every advance and the character set are those of the PDF font', async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    const characters = font
      .getCharacterSet()
      .filter((code) => code >= FIRST_PRINTABLE && code !== DELETE)
      .map((code) => String.fromCodePoint(code));
    expect(Object.keys(HELVETICA_ADVANCES).sort()).toEqual([...characters].sort());
    for (const character of characters) {
      expect(HELVETICA_ADVANCES[character], character).toBeCloseTo(font.widthOfTextAtSize(character, TEXT_METRICS.unitsPerSize), 6);
    }
  });
});
