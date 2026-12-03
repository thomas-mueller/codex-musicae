import { PDFArray, PDFDocument } from 'pdf-lib';
import type { PDFRef } from 'pdf-lib';

import type { PdfEdits, PdfWriteError } from '../../ports/pdf-writer';
import { err, ok } from '../../ports/result';
import type { Result } from '../../ports/result';
import { writeEmbeddedJson } from './embedded-json';
import { buildInk } from './ink-annotation';
import { name } from './pdf-objects';
import { removeInk } from './remove-ink';
import { buildStamp } from './stamp-annotation';
import { buildText } from './text-annotation';
import { Cancelled, mapWriteError } from './write-error';

/** Loads without touching the document information (SAV-013); encrypted or damaged files give `invalid-pdf`. */
export async function loadDocument(bytes: Uint8Array): Promise<Result<PDFDocument, PdfWriteError>> {
  try {
    return ok(await PDFDocument.load(bytes, { updateMetadata: false }));
  } catch {
    return err('invalid-pdf');
  }
}

/** Puts a new annotation on a page; nothing is built for a page the document does not have. */
function addAnnotation(doc: PDFDocument, pageIndex: number, build: () => PDFRef): void {
  const page = doc.getPages()[pageIndex];
  if (page) {
    const annots = page.node.lookupMaybe(name('Annots'), PDFArray) ?? doc.context.obj([]);
    annots.push(build());
    page.node.set(name('Annots'), annots);
  }
}

/** SAV-006, SAV-010, SAV-013, SAV-018: remove annotations, add ink, texts and stamps, replace the attachment; everything else stays as it was. */
export async function applyEdits(
  bytes: Uint8Array,
  edits: PdfEdits,
  key: string,
  isCancelled: () => boolean,
): Promise<Result<Uint8Array, PdfWriteError>> {
  const checkpoint = (): void => {
    if (isCancelled()) {
      throw new Cancelled();
    }
  };
  try {
    checkpoint();
    const loaded = await loadDocument(bytes);
    if (!loaded.ok) {
      return loaded;
    }
    const doc = loaded.value;
    checkpoint();
    for (const removal of edits.removeInk) {
      removeInk(doc, removal.pageIndex, removal.annotationRef);
    }
    checkpoint();
    for (const ink of edits.addInk) {
      addAnnotation(doc, ink.pageIndex, () => buildInk(doc, ink));
      checkpoint();
    }
    for (const note of edits.addText ?? []) {
      addAnnotation(doc, note.pageIndex, () => buildText(doc, note));
      checkpoint();
    }
    for (const note of edits.addStamp ?? []) {
      addAnnotation(doc, note.pageIndex, () => buildStamp(doc, note));
      checkpoint();
    }
    if (edits.embeddedJson !== null) {
      writeEmbeddedJson(doc, key, edits.embeddedJson);
    }
    checkpoint();
    return ok(await doc.save({ useObjectStreams: false }));
  } catch (thrown) {
    return mapWriteError(thrown);
  }
}
