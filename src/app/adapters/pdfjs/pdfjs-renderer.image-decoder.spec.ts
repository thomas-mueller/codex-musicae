import { describe, expect, it, vi } from 'vitest';

import { PdfJsRenderer } from './pdfjs-renderer';
import type { PdfjsDocument, PdfjsModule } from './pdfjs-renderer';

async function openedWith(imageDecoder: boolean | undefined): Promise<Record<string, unknown>> {
  const doc: PdfjsDocument = { numPages: 1, getPage: () => Promise.reject(new Error('unused')), destroy: () => Promise.resolve() };
  const getDocument = vi.fn((_source: Record<string, unknown>) => ({ promise: Promise.resolve(doc), destroy: () => Promise.resolve() }));
  const module: PdfjsModule = { GlobalWorkerOptions: { workerSrc: '' }, getDocument };
  const renderer = new PdfJsRenderer({ loadModule: () => Promise.resolve(module), baseUri: 'http://localhost/app/', ...(imageDecoder === undefined ? {} : { imageDecoder }) });
  expect((await renderer.open(new Uint8Array([1]))).ok).toBe(true);
  return getDocument.mock.calls[0]![0];
}

describe('PdfJsRenderer and ImageDecoder', () => {
  it('NFR-028 says nothing to pdf.js about ImageDecoder unless it is to stay unused', async () => {
    expect(await openedWith(undefined)).not.toHaveProperty('isImageDecoderSupported');
    expect(await openedWith(true)).not.toHaveProperty('isImageDecoderSupported');
  });

  it('NFR-028 tells pdf.js to decode without ImageDecoder when it is to stay unused', async () => {
    expect(await openedWith(false)).toHaveProperty('isImageDecoderSupported', false);
  });
});
