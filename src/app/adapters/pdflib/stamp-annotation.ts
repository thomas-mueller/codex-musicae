import { PDFHexString, PDFString, StandardFonts } from 'pdf-lib';
import type { PDFDocument, PDFRef } from 'pdf-lib';

import { STAMP_SHAPES } from '../../../config/stamp-shapes';
import { TUNABLES } from '../../../config/tunables';
import { parsePath, stampBoxSize, stampRect } from '../../core/stamp-note';
import type { PathCommand, StampNote, StampShape } from '../../core/stamp-note';
import { buildOwn, FONT, fontResources, shownText } from './own-annotation';
import { fixed, rgbOf, rounded } from './pdf-objects';

const OPERATORS: Readonly<Record<PathCommand['op'], string>> = { M: 'm', L: 'l', C: 'c', Z: 'h' };

/** The outline or the line of text, with the left bottom corner of the shape's box at the origin of the form. */
function drawingOf(note: StampNote, shape: StampShape): string[] {
  const [left, bottom] = shape.box;
  const outline = (path: string) => [
    ...parsePath(path).map(({ op, values }) => {
      const numbers = values.map((value, i) => fixed((value - (i % 2 === 0 ? left : bottom)) * note.sizePt));
      return [...numbers, OPERATORS[op]].join(' ');
    }),
    'f',
  ];
  if ('text' in shape) {
    return [
      'BT',
      `/${FONT} ${fixed(note.sizePt)} Tf`,
      `1 0 0 1 ${fixed(-left * note.sizePt)} ${fixed(-bottom * note.sizePt)} Tm`,
      `${shownText(shape.text).toString()} Tj`,
      'ET',
      ...(shape.accidental === undefined ? [] : outline(shape.accidental)),
    ];
  }
  return outline(shape.path);
}

/**
 * SAV-018, DEC-201: the `/Stamp` annotation of one stamp; the symbol is drawn into its appearance stream, so no font file
 * goes into the PDF. A symbol this version does not have is never written: it is not loaded either.
 */
export function buildStamp(doc: PDFDocument, note: StampNote): PDFRef {
  const shape = STAMP_SHAPES[note.symbol] as StampShape;
  const color = rgbOf(note.color).map(rounded).map(fixed).join(' ');
  return buildOwn(doc, note, {
    subtype: 'Stamp',
    rect: stampRect(note, shape),
    size: stampBoxSize(shape, note.sizePt),
    content: ['q', `${color} rg`, ...drawingOf(note, shape), 'Q'].join('\n'),
    resources: 'text' in shape ? fontResources(shape.italic ? StandardFonts.HelveticaOblique : StandardFonts.Helvetica) : {},
    entries: { Name: `${TUNABLES.pdfWriter.privateKey}Stamp`, Contents: PDFHexString.fromText(note.symbol) },
    own: { Symbol: PDFString.of(note.symbol) },
  });
}
