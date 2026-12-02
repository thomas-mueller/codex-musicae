import { PDFDict, PDFName, PDFNumber, PDFStream } from 'pdf-lib';
import type { PDFDocument, PDFPage } from 'pdf-lib';

import type { PageImageWidths } from '../../core/scan-resolution';
import { dictOf, name } from './pdf-objects';

/** The pixel widths of the pictures a page lists among its resources; null where that list does not tell the whole story. */
function widthsOfPage(doc: PDFDocument, page: PDFPage): PageImageWidths {
  const resources = page.node.Resources();
  const listed = resources ? dictOf(resources, 'XObject') : undefined;
  const widths: number[] = [];
  for (const [, entry] of listed?.entries() ?? []) {
    const object = doc.context.lookup(entry);
    const dict = object instanceof PDFStream ? object.dict : object instanceof PDFDict ? object : undefined;
    if (dict?.lookup(name('Subtype')) !== PDFName.of('Image')) {
      return null; // a form may draw pictures of its own
    }
    const width = dict.lookup(name('Width'));
    if (!(width instanceof PDFNumber)) {
      return null;
    }
    widths.push(width.asNumber());
  }
  // without a listed picture the page may still hold one written into its content
  return widths.length > 0 ? widths : null;
}

/** DET-036: what every page lists, read from the descriptions of the pictures; no picture is decoded. */
export function pageImageWidthsOf(doc: PDFDocument): PageImageWidths[] {
  return doc.getPages().map((page) => {
    try {
      return widthsOfPage(doc, page);
    } catch {
      return null;
    }
  });
}
