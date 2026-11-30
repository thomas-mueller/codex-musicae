import { describe, expect, it, vi } from 'vitest';

import { PdfJsRenderer } from './pdfjs-renderer';
import type { PdfjsDocument, PdfjsModule, PdfjsPage, PdfjsRenderParams } from './pdfjs-renderer';
import { WorkingResolutionRenderer } from './working-resolution-renderer';

const OPS = { save: 1, restore: 2, transform: 3, paintImageXObject: 6 };

interface Setup {
  readonly rotate?: number;
  /** What pdf.js kept of the picture. */
  readonly picture?: { width: number; height: number; data?: Uint8Array; kind?: number };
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
    warmPages: 1,
    baseUri: 'http://localhost/app/',
    visibility: { hidden: () => false, onHidden: () => () => undefined },
  });
  return { renderer, renders, viewports, canvases, getOperatorList, cleanup: page.cleanup as ReturnType<typeof vi.fn> };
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

  const SAMPLES = new Uint8Array([1, 2, 3]);
  const KEPT = { width: 1250, height: 1667, data: SAMPLES, kind: 1 };
  const read = async (options: Parameters<typeof setup>[0], wants = true) => {
    const made = await setup(options);
    const opened = await made.renderer.open(new Uint8Array([1]));
    if (!opened.ok) throw new Error('open failed');
    const result = await opened.value.scanImage!(0, () => wants, signal);
    if (!result.ok) throw new Error(result.error);
    return { ...made, handle: opened.value, found: result.value };
  };

  it('DET-037 gives a copy of the decoded samples from one read and keeps nothing of the page', async () => {
    const { found, getOperatorList, cleanup } = await read({ picture: KEPT });
    expect(found?.pixels).toEqual({ data: SAMPLES, width: 1250, height: 1667, format: 'gray1' });
    expect(found?.pixels?.data).not.toBe(SAMPLES); // the caller may give them away
    expect(getOperatorList).toHaveBeenCalledTimes(1);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  for (const [kind, format] of [[2, 'rgb'], [3, 'rgba']] as const) {
    it(`DET-037 names pdf.js's kind ${kind} ${format}`, async () => {
      const { found } = await read({ picture: { ...KEPT, kind } });
      expect(found?.pixels?.format).toBe(format);
    });
  }

  it('DET-037 a later run reads the page again for its samples', async () => {
    const { handle, getOperatorList } = await read({ picture: KEPT });
    const again = await handle.scanImage!(0, () => true, signal);
    expect(getOperatorList).toHaveBeenCalledTimes(2);
    expect(again.ok && again.value?.pixels).toBeTruthy();
  });

  for (const [name, options, wants] of [
    ['pdf.js kept no samples', { picture: { width: 1250, height: 1667 } }, true],
    ['their kind is not known', { picture: { ...KEPT, kind: 9 } }, true],
    ['the page draws more than the picture', { picture: KEPT, extraOps: [99] }, true],
    ['the caller does not want them', { picture: KEPT }, false],
  ] as const) {
    it(`DET-037 NFR-026 no pixels where ${name}; the page stays warm for the render that follows`, async () => {
      const { found, cleanup } = await read(options, wants);
      expect(found?.pixels).toBeNull();
      expect(cleanup).not.toHaveBeenCalled();
    });
  }
});
