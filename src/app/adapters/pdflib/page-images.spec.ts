// @vitest-environment node
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import { createPdfWriterApi } from './pdf-writer-api';

/** A PNG of 3 x 2 pixels. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEElEQVR4nGP4z8AARwjWfwBX2QX7mXkfjQAAAABJRU5ErkJggg==';
const SIZE: [number, number] = [600, 800];

async function widthsOf(build: (doc: PDFDocument) => Promise<void>) {
  const doc = await PDFDocument.create();
  await build(doc);
  const result = await createPdfWriterApi().pageImageWidths(await doc.save());
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe('pdf-writer page pictures', () => {
  it('DET-036 gives the pixel width of the pictures of each page, and null for a page that lists none', async () => {
    const widths = await widthsOf(async (doc) => {
      const picture = await doc.embedPng(PNG);
      doc.addPage(SIZE).drawImage(picture, { x: 0, y: 0, width: 600, height: 800 });
      doc.addPage(SIZE);
    });
    expect(widths).toEqual([[3], null]);
  });

  it('DET-036 a page that draws a form gives no answer: the form may hold pictures', async () => {
    const widths = await widthsOf(async (doc) => {
      const other = await PDFDocument.create();
      other.addPage(SIZE).drawRectangle({ width: 10, height: 10 });
      const [form] = await doc.embedPdf(await other.save());
      const page = doc.addPage(SIZE);
      page.drawImage(await doc.embedPng(PNG), { x: 0, y: 0, width: 600, height: 800 });
      page.drawPage(form!);
    });
    expect(widths).toEqual([null]);
  });

  it('DET-036 bytes that are no PDF are a typed error', async () => {
    const result = await createPdfWriterApi().pageImageWidths(new Uint8Array([1, 2, 3]));
    expect(result.ok).toBe(false);
  });
});
