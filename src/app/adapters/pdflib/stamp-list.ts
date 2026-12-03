import type { PDFDocument } from 'pdf-lib';

import { stampCenterOfRect } from '../../core/stamp-note';
import type { ExistingStamp } from '../../ports/pdf-writer';
import { ownAnnotations } from './own-annotation';
import { name, textOf } from './pdf-objects';

/** SAV-018: the app's stamps; the place is that of `/Rect`, so a move by another program is followed (DEC-201). */
export function listStampsOf(doc: PDFDocument): ExistingStamp[] {
  return ownAnnotations(doc, 'Stamp').flatMap(({ id, pageIndex, color, sizePt, rotate, rect, own }) => {
    const symbol = textOf(own.lookup(name('Symbol')));
    return symbol === null ? [] : [{ annotationRef: `nm:${id}`, note: { id, pageIndex, at: stampCenterOfRect(rect), symbol, sizePt, color, rotate } }];
  });
}
