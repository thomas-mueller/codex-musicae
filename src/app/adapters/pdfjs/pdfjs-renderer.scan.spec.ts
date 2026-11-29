import { describe, expect, it, vi } from 'vitest';

import { PdfJsRenderer } from './pdfjs-renderer';
import type { PdfjsDocument, PdfjsModule, PdfjsPage, PdfjsRenderParams } from './pdfjs-renderer';
import { WorkingResolutionRenderer } from './working-resolution-renderer';

const OPS = { save: 1, restore: 2, transform: 3, paintImageXObject: 6 };

interface Setup {
  readonly rotate?: number;
  /** What pdf.js kept of the picture. */
  readonly picture?: { width: number; height: number; bitmap?: ImageBitmap };
  readonly extraOps?: readonly number[];
}

async function setup({ rotate = 0, picture, extraOps = [] }: Setup = {}) {
  const renders: PdfjsRenderParams[] = [];
  const viewports: { scale: number; offsetX?: number; offsetY?: number }[] = [];
  const getOperatorList = vi.fn(() =>
    Promise.resolve({
      fnArray: [OPS.transform, OPS.paintImageXObject, ...extraOps],
      argsArray: [[600, 0, 0, 800, 0, 0], ['img', 1250, 1667], ...extraOps.map(() => null)],
    }),
  );
  const copies: ImageBitmap[] = [];
  const page: PdfjsPage = {
    view: [0, 0, 600, 800],
    rotate,
    getViewport: (options) => {
      viewports.push(options);
      return { width: 600 * options.scale, height: 800 * options.scale };
    },
    render: (params) => {
      renders.push(params);
      return { promise: Promise.resolve(), cancel: vi.fn() };
    },
    cleanup: vi.fn(),
    getOperatorList,
    objs: { get: (_id, callback) => callback(picture ?? null) },
  };
  const doc: PdfjsDocument = { numPages: 1, getPage: () => Promise.resolve(page), destroy: () => Promise.resolve() };
  const module: PdfjsModule = { GlobalWorkerOptions: { workerSrc: '' }, OPS, getDocument: () => ({ promise: Promise.resolve(doc), destroy: () => Promise.resolve() }) };
  const canvases: [number, number][] = [];
  const renderer = new PdfJsRenderer({
    loadModule: () => Promise.resolve(module),
    createCanvas: (width, height) => {
      canvases.push([width, height]);
      return { width, height, getContext: () => ({}) };
    },
    createBitmap: () => Promise.resolve({ width: 1, height: 1, close: vi.fn() } as unknown as ImageBitmap),
    copyBitmap: (bitmap) => {
      copies.push(bitmap);
      return Promise.resolve({ width: bitmap.width, height: bitmap.height, close: vi.fn() } as unknown as ImageBitmap);
    },
    warmPages: 1,
    baseUri: 'http://localhost/app/',
    visibility: { hidden: () => false, onHidden: () => () => undefined },
  });
  return { renderer, renders, viewports, canvases, getOperatorList, copies, cleanup: page.cleanup as ReturnType<typeof vi.fn> };
}

const signal = new AbortController().signal;

describe('PdfJsRenderer and page scans', () => {
  it('DET-036 reads the scan of a page once', async () => {
    const { renderer, getOperatorList } = await setup();
    const opened = await renderer.open(new Uint8Array([1]));
    if (!opened.ok) throw new Error('open failed');
    const first = await opened.value.scanImage!(0, () => false, signal);
    expect(first).toEqual({ ok: true, value: { scan: { widthPx: 1250, heightPx: 1667, rect: { x: 0, y: 0, width: 600, height: 800 } }, pixels: null } });
    expect(await opened.value.scanImage!(0, () => false, signal)).toEqual(first);
    expect(getOperatorList).toHaveBeenCalledTimes(1);
  });

  it('DET-036 a rotated page has no scan to detect from', async () => {
    const { renderer, getOperatorList } = await setup({ rotate: 90 });
    const opened = await renderer.open(new Uint8Array([1]));
    if (!opened.ok) throw new Error('open failed');
    expect(await opened.value.scanImage!(0, () => false, signal)).toEqual({ ok: true, value: null });
    expect(getOperatorList).not.toHaveBeenCalled();
  });

  it('DET-036 a scale down that differs from the one across is a transform; without it nothing is added', async () => {
    const { renderer, renders, canvases } = await setup();
    const opened = await renderer.open(new Uint8Array([1]));
    if (!opened.ok) throw new Error('open failed');
    const region = { x: 0, y: 0, width: 600, height: 800 };
    await opened.value.renderRegion({ pageIndex: 0, region, scale: 2, scaleY: 2.5 }, signal);
    await opened.value.renderRegion({ pageIndex: 0, region, scale: 2, scaleY: 2 }, signal);
    expect(canvases).toEqual([[1200, 2000], [1200, 1600]]);
    expect(renders[0]!.transform).toEqual([1, 0, 0, 1.25, 0, 0]);
    expect(renders[1]).not.toHaveProperty('transform');
  });

  it('DET-036 NFR-025 a render from the source passes the working raster by', async () => {
    const { renderer, canvases } = await setup();
    const working = new WorkingResolutionRenderer(renderer);
    const opened = await working.open(new Uint8Array([1]));
    if (!opened.ok) throw new Error('open failed');
    const result = await opened.value.renderRegion({ pageIndex: 0, region: { x: 0, y: 0, width: 600, height: 800 }, scale: 2, fromSource: true }, signal);
    expect(result.ok).toBe(true);
    expect(canvases).toEqual([[1200, 1600]]); // the asked size, not the working raster
    expect(working.stats.directRenders).toBe(1);
    expect((await opened.value.scanImage!(0, () => false, signal)).ok).toBe(true);
  });

  const BITMAP = { width: 1250, height: 1667 } as ImageBitmap;
  const KEPT = { width: 1250, height: 1667, bitmap: BITMAP };
  const read = async (options: Parameters<typeof setup>[0], wants = true) => {
    const made = await setup(options);
    const opened = await made.renderer.open(new Uint8Array([1]));
    if (!opened.ok) throw new Error('open failed');
    const result = await opened.value.scanImage!(0, () => wants, signal);
    if (!result.ok) throw new Error(result.error);
    return { ...made, handle: opened.value, found: result.value };
  };

  it('DET-037 gives a copy of the decoded picture from one read and keeps nothing of the page', async () => {
    const { found, copies, getOperatorList, cleanup } = await read({ picture: KEPT });
    expect(found?.pixels).toMatchObject({ width: 1250, height: 1667 });
    expect(copies).toEqual([BITMAP]);
    expect(getOperatorList).toHaveBeenCalledTimes(1);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('DET-037 a picture pdf.js reduced is handed out as it is', async () => {
    const { found } = await read({ picture: { width: 625, height: 833, bitmap: { width: 625, height: 833 } as ImageBitmap } });
    expect(found?.pixels).toMatchObject({ width: 625, height: 833 });
  });

  it('DET-037 a later run reads the page again for its pixels', async () => {
    const { handle, getOperatorList, copies } = await read({ picture: KEPT });
    await handle.scanImage!(0, () => true, signal);
    expect(getOperatorList).toHaveBeenCalledTimes(2);
    expect(copies).toHaveLength(2);
  });

  for (const [name, options, wants] of [
    ['pdf.js kept no bitmap', { picture: { width: 1250, height: 1667 } }, true],
    ['the page draws more than the picture', { picture: KEPT, extraOps: [99] }, true],
    ['the caller does not want them', { picture: KEPT }, false],
  ] as const) {
    it(`DET-037 NFR-026 no pixels where ${name}; the page stays warm for the render that follows`, async () => {
      const { found, copies, cleanup } = await read(options, wants);
      expect(found?.pixels).toBeNull();
      expect(copies).toEqual([]);
      expect(cleanup).not.toHaveBeenCalled();
    });
  }
});
