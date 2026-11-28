import { describe, expect, it, vi } from 'vitest';

import { TUNABLES } from '../../../config/tunables';
import { PdfJsRenderer } from './pdfjs-renderer';
import type { PageVisibility, PdfjsDocument, PdfjsModule, PdfjsPage, PdfjsRenderParams } from './pdfjs-renderer';

const REGION = { pageIndex: 0, region: { x: 0, y: 0, width: 100, height: 50 }, scale: 1 };
/** One layer shown on screen only and one hidden on screen only, as a document with print settings of its own has them. */
const SCREEN_LAYERS: ReadonlyArray<readonly [string, { readonly visible: boolean }]> = [
  ['notes', { visible: true }],
  ['watermark', { visible: false }],
];

/** Layer settings as pdf.js hands them out: made for one intent, each layer changeable. */
function layersFor(intent: 'display' | 'print') {
  const set = new Map<string, boolean>();
  return {
    intent,
    set,
    setVisibility: (id: string, visible: boolean) => void set.set(id, visible),
    [Symbol.iterator]: () => SCREEN_LAYERS[Symbol.iterator](),
  };
}

class Cancelled extends Error {
  override readonly name = 'RenderingCancelledException';
}

/** A render that finishes only when the test says so, or rejects when it is cancelled. */
interface Render {
  readonly params: PdfjsRenderParams;
  finish(): void;
  cancelled: boolean;
}

async function setup(startHidden: boolean) {
  let hidden = startHidden;
  const watchers = new Set<() => void>();
  const visibility: PageVisibility = {
    hidden: () => hidden,
    onHidden: (callback) => {
      watchers.add(callback);
      return () => watchers.delete(callback);
    },
  };
  const renders: Render[] = [];
  const page: PdfjsPage = {
    view: [0, 0, 595, 842],
    rotate: 0,
    getViewport: () => ({ width: 595, height: 842 }),
    render: (params) => {
      let finish!: () => void;
      let fail!: (e: Error) => void;
      const promise = new Promise<void>((resolve, reject) => {
        finish = resolve;
        fail = reject;
      });
      const render: Render = { params, finish, cancelled: false };
      renders.push(render);
      return {
        promise,
        cancel: () => {
          render.cancelled = true;
          fail(new Cancelled());
        },
      };
    },
    cleanup: vi.fn(),
  };
  const getOptionalContentConfig = vi.fn(({ intent }: { intent: 'display' | 'print' }) => Promise.resolve(layersFor(intent)));
  const doc: PdfjsDocument = { numPages: 1, getPage: () => Promise.resolve(page), destroy: () => Promise.resolve(), getOptionalContentConfig };
  const module: PdfjsModule = { GlobalWorkerOptions: { workerSrc: '' }, getDocument: () => ({ promise: Promise.resolve(doc), destroy: () => Promise.resolve() }) };
  const canvases: { width: number; height: number }[] = [];
  const renderer = new PdfJsRenderer({
    loadModule: () => Promise.resolve(module),
    createCanvas: (width, height) => {
      const canvas = { width, height, getContext: () => ({}) };
      canvases.push(canvas);
      return canvas;
    },
    createBitmap: () => Promise.resolve({ close: vi.fn() } as unknown as ImageBitmap),
    baseUri: 'http://localhost/app/',
    visibility,
  });
  const opened = await renderer.open(new Uint8Array([1]));
  if (!opened.ok) {
    throw new Error('open failed');
  }
  const hide = (): void => {
    hidden = true;
    [...watchers].forEach((callback) => callback());
  };
  const rendered = async (count: number): Promise<void> => {
    for (let i = 0; i < 50 && renders.length < count; i++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(renders).toHaveLength(count);
  };
  return { handle: opened.value, renders, canvases, watchers, hide, rendered, getOptionalContentConfig };
}

describe('PdfJsRenderer with a hidden page', () => {
  it('DET-027 a visible page is rendered with the arguments of a display render only', async () => {
    const { handle, renders, rendered, watchers, getOptionalContentConfig } = await setup(false);
    const result = handle.renderRegion(REGION, new AbortController().signal);
    await rendered(1);
    expect(Object.keys(renders[0]!.params).sort()).toEqual(['annotationMode', 'canvas', 'canvasContext', 'viewport']);
    renders[0]!.finish();
    expect((await result).ok).toBe(true);
    expect(getOptionalContentConfig).not.toHaveBeenCalled();
    expect(watchers.size).toBe(0);
  });

  it('DET-027 a hidden page is rendered with the print intent, which needs no animation frames, with the layers of the screen', async () => {
    const { handle, renders, rendered } = await setup(true);
    const result = handle.renderRegion(REGION, new AbortController().signal);
    await rendered(1);
    expect(renders[0]!.params).toMatchObject({ intent: 'print', annotationMode: TUNABLES.pdf.annotationModeDisable });
    // pdf.js refuses settings made for another intent than the render's: they are print settings, set to what the screen shows
    const layers = (await renders[0]!.params.optionalContentConfigPromise) as ReturnType<typeof layersFor>;
    expect(layers.intent).toBe('print');
    expect([...layers.set]).toEqual([['notes', true], ['watermark', false]]);
    renders[0]!.finish();
    expect((await result).ok).toBe(true);
  });

  it('DET-027 a display render the page is hidden during starts again as a print render on a new canvas', async () => {
    const { handle, renders, rendered, canvases, hide, watchers } = await setup(false);
    const result = handle.renderRegion(REGION, new AbortController().signal);
    await rendered(1);
    hide();
    await rendered(2);
    expect(renders[0]!.cancelled).toBe(true);
    expect(renders[1]!.params.intent).toBe('print');
    expect(canvases).toHaveLength(2);
    expect(canvases[0]).toMatchObject({ width: 0, height: 0 }); // released
    renders[1]!.finish();
    expect((await result).ok).toBe(true);
    expect(watchers.size).toBe(0);
  });

  it('NFR-008 an abort cancels the render and is not started again', async () => {
    const { handle, renders, rendered, watchers } = await setup(false);
    const controller = new AbortController();
    const result = handle.renderRegion(REGION, controller.signal);
    await rendered(1);
    controller.abort();
    expect(await result).toMatchObject({ ok: false, error: 'cancelled' });
    expect(renders).toHaveLength(1);
    expect(watchers.size).toBe(0);
  });

  it('DET-027 an abort while the print render runs still answers cancelled', async () => {
    const { handle, renders, rendered, hide } = await setup(false);
    const controller = new AbortController();
    const result = handle.renderRegion(REGION, controller.signal);
    await rendered(1);
    hide();
    await rendered(2);
    controller.abort();
    expect(await result).toMatchObject({ ok: false, error: 'cancelled' });
    expect(renders[1]!.cancelled).toBe(true);
  });
});
