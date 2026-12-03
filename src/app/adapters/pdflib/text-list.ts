import type { PDFDocument } from 'pdf-lib';

import { textAnchorOfRect } from '../../core/text-note';
import type { ExistingText } from '../../ports/pdf-writer';
import { ownAnnotations } from './own-annotation';
import { name, textOf } from './pdf-objects';

const LINE_BREAKS = /\r\n?/g;

/**
 * SAV-018: the app's texts. Text and place are the annotation's own (`/Contents`, `/Rect`), so a change by another program
 * is followed (DEC-201).
 */
export function listTextsOf(doc: PDFDocument): ExistingText[] {
  return ownAnnotations(doc, 'FreeText').flatMap(({ id, pageIndex, color, sizePt, rotate, rect, annotation }) => {
    const contents = textOf(annotation.lookup(name('Contents')));
    if (contents === null) {
      return [];
    }
    const note = { id, pageIndex, at: textAnchorOfRect(rect, rotate), text: contents.replace(LINE_BREAKS, '\n'), sizePt, color, rotate };
    return [{ annotationRef: `nm:${id}`, note }];
  });
}
