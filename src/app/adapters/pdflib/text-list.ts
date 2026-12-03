import { PDFArray, PDFDict, PDFRef } from 'pdf-lib';
import type { PDFDocument } from 'pdf-lib';

import { TUNABLES } from '../../../config/tunables';
import { PAGE_ROTATIONS } from '../../core/geometry';
import { textAnchorOfRect } from '../../core/text-note';
import type { TextNote } from '../../core/text-note';
import type { ExistingText } from '../../ports/pdf-writer';
import { arrayOf, colorOf, dictOf, name, numberOf, numbersOf, textOf } from './pdf-objects';

const PDF = TUNABLES.pdfWriter;
const RECT_LENGTH = 4;
const LINE_BREAKS = /\r\n?/g;

/**
 * The text of one annotation, or null: only a `/FreeText` with a name and a complete private entry of this app is one of its
 * texts; everything else is left alone (SAV-013). Text and place are the annotation's own, so a change by another program
 * is followed (DEC-201).
 */
function noteOf(annotation: PDFDict, pageIndex: number): TextNote | null {
  const own = dictOf(annotation, PDF.privateKey);
  if (!own || annotation.lookup(name('Subtype'))?.toString() !== '/FreeText' || numberOf(own.lookup(name('V'))) !== PDF.privateVersion) {
    return null;
  }
  const id = textOf(annotation.lookup(name('NM')));
  const contents = textOf(annotation.lookup(name('Contents')));
  const color = numbersOf(arrayOf(own, 'Color'));
  const sizePt = numberOf(own.lookup(name('Size')));
  const rotate = PAGE_ROTATIONS.find((r) => r === numberOf(own.lookup(name('Rotate'))));
  const corners = numbersOf(arrayOf(annotation, 'Rect'));
  if (id === null || contents === null || color.length !== PDF.rgbComponents || sizePt === null || sizePt <= 0 || rotate === undefined || corners.length !== RECT_LENGTH) {
    return null;
  }
  // a rectangle may be written with any two opposite corners
  const [a = 0, b = 0, c = 0, d = 0] = corners;
  const rect = [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)] as const;
  return { id, pageIndex, at: textAnchorOfRect(rect, rotate), text: contents.replace(LINE_BREAKS, '\n'), sizePt, color: colorOf(color), rotate };
}

/** SAV-018: the app's texts that are indirect objects, page by page, in the order of the pages' annotations. */
export function listTextsOf(doc: PDFDocument): ExistingText[] {
  return doc.getPages().flatMap((page, pageIndex) => {
    const annots = page.node.lookupMaybe(name('Annots'), PDFArray);
    const texts: ExistingText[] = [];
    for (let i = 0; annots && i < annots.size(); i++) {
      const entry = annots.get(i);
      const annotation = entry instanceof PDFRef ? doc.context.lookupMaybe(entry, PDFDict) : undefined;
      const note = annotation ? noteOf(annotation, pageIndex) : null;
      if (note) {
        texts.push({ annotationRef: `nm:${note.id}`, note });
      }
    }
    return texts;
  });
}
