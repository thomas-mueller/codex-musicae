import { describe, expect, it, vi } from 'vitest';

import { PdfJsRenderer } from './pdfjs-renderer';
import type { PdfjsDocument, PdfjsModule } from './pdfjs-renderer';

describe('PdfJsRenderer document options', () => {
  it('NFR-028 DET-035 in every browser pdf.js decodes pictures with its own code and makes no bitmaps in its worker', async () => {
    const doc: PdfjsDocument = { numPages: 1, getPage: () => Promise.reject(new Error('unused')), destroy: () => Promise.resolve() };
    const getDocument = vi.fn((_source: Record<string, unknown>) => ({ promise: Promise.resolve(doc), destroy: () => Promise.resolve() }));
    const module: PdfjsModule = { GlobalWorkerOptions: { workerSrc: '' }, getDocument };
    const renderer = new PdfJsRenderer({ loadModule: () => Promise.resolve(module), baseUri: 'http://localhost/app/' });
    expect((await renderer.open(new Uint8Array([1]))).ok).toBe(true);
    expect(getDocument.mock.calls[0]![0]).toMatchObject({ isImageDecoderSupported: false, isOffscreenCanvasSupported: false });
  });
});
