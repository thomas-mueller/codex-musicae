import { PDFHexString, PDFString } from 'pdf-lib';
import type { PDFDocument, PDFRef } from 'pdf-lib';

import { TEXT_METRICS } from '../../../config/text-metrics';
import { textBoxSize, textLines, textRect } from '../../core/text-note';
import type { TextNote } from '../../core/text-note';
import { buildOwn, FONT, FONT_RESOURCES, shownText } from './own-annotation';
import { fixed, rgbOf, rounded } from './pdf-objects';

/** One line below the other, from the top of an upright box of the given height. */
function contentOf(note: TextNote, color: string, height: number): string {
  const lines = textLines(note.text).flatMap((line, index) => {
    const baseline = height - note.sizePt * (TEXT_METRICS.ascent + index * TEXT_METRICS.lineHeight);
    return [`1 0 0 1 0 ${fixed(baseline)} Tm`, `${shownText(line).toString()} Tj`];
  });
  return ['q', `${color} rg`, 'BT', `/${FONT} ${fixed(note.sizePt)} Tf`, ...lines, 'ET', 'Q'].join('\n');
}

/** SAV-018, DEC-201: the `/FreeText` annotation of one text. */
export function buildText(doc: PDFDocument, note: TextNote): PDFRef {
  const size = textBoxSize(note.text, note.sizePt, TEXT_METRICS);
  const color = rgbOf(note.color).map(rounded).map(fixed).join(' ');
  return buildOwn(doc, note, {
    subtype: 'FreeText',
    rect: textRect(note, TEXT_METRICS),
    size,
    content: contentOf(note, color, size.height),
    resources: FONT_RESOURCES,
    entries: {
      Contents: PDFHexString.fromText(note.text),
      DA: PDFString.of(`${color} rg /${FONT} ${fixed(note.sizePt)} Tf`),
      BS: doc.context.obj({ W: 0 }),
      Rotate: note.rotate,
    },
  });
}
