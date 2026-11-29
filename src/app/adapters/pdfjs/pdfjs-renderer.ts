import { TUNABLES } from '../../../config/tunables';
import type { PageBox, PageRotation } from '../../core/geometry';
import type { PageScan } from '../../core/scan-resolution';
import { findPageScan, pictureIdOf, showsOnlyPicture } from './page-scan';
import type { OperatorList } from './page-scan';
import type {
  PdfDocumentHandle,
  PdfOpenError,
  PdfPageInfo,
  PdfRenderError,
  PdfRenderer,
  RenderRequest,
  ScanImage,
} from '../../ports/pdf-renderer';
import { err, ok } from '../../ports/result';
import type { Result } from '../../ports/result';

export interface PdfjsRenderParams {
  readonly canvasContext: unknown;
  readonly canvas: null;
  readonly viewport: unknown;
  readonly annotationMode: number;
  /** Set only for a hidden page (DET-027); absent, pdf.js renders for display. */
  readonly intent?: 'print';
  readonly optionalContentConfigPromise?: Promise<unknown>;
  /** DET-036: applied before the viewport's own transform; set only where the scale down differs from the one across. */
  readonly transform?: readonly number[];
}

/** Whether the page is hidden, and when it becomes so (lets unit tests inject a fake). */
export interface PageVisibility {
  hidden(): boolean;
  /** Calls `callback` each time the page becomes hidden, until the returned function is called. */
  onHidden(callback: () => void): () => void;
}

function documentVisibility(): PageVisibility {
  const hidden = (): boolean => document.visibilityState === 'hidden';
  return {
    hidden,
    onHidden: (callback) => {
      const listener = (): void => {
        if (hidden()) callback();
      };
      document.addEventListener('visibilitychange', listener);
      return () => document.removeEventListener('visibilitychange', listener);
    },
  };
}

/** The part of a pdf.js page that the adapter uses (lets unit tests inject a fake). */
export interface PdfjsPage {
  readonly view: readonly [number, number, number, number];
  readonly rotate: number;
  getViewport(options: { scale: number; offsetX?: number; offsetY?: number }): { width: number; height: number };
  render(params: PdfjsRenderParams): {
    promise: Promise<void>;
    cancel(): void;
  };
  cleanup(): void;
  /** What the page draws; every pdf.js page has it. */
  getOperatorList?(options: { annotationMode: number }): Promise<OperatorList>;
  /** The decoded objects of the page, and those shared by pages; filled while the operator list is read. */
  readonly objs?: PdfjsObjects;
  readonly commonObjs?: PdfjsObjects;
}

interface PdfjsObjects {
  get(id: string, callback: (value: unknown) => void): void;
}

/** What pdf.js keeps of a decoded picture; `bitmap` is absent where it keeps raw samples instead. */
interface PdfjsPicture {
  readonly bitmap?: ImageBitmap;
}

/** pdf.js's prefix of the ids of objects shared by pages. */
const SHARED_ID = 'g_';

/** The part of pdf.js's layer settings (optional content) the adapter uses: layer ids with their visibility. */
interface PdfjsLayers extends Iterable<readonly [string, { readonly visible: boolean }]> {
  setVisibility(id: string, visible: boolean, preserveRadioGroups: boolean): void;
}

export interface PdfjsDocument {
  readonly numPages: number;
  getPage(pageNumber: number): Promise<PdfjsPage>;
  /** A new copy of the layer settings of the document for `intent`; every pdf.js document has it. */
  getOptionalContentConfig?(options: { intent: 'display' | 'print' }): Promise<PdfjsLayers>;
  destroy(): Promise<void>;
}

export interface PdfjsModule {
  readonly GlobalWorkerOptions: { workerSrc: string };
  /** pdf.js's table of operator numbers. */
  readonly OPS?: Readonly<Record<string, number>>;
  getDocument(source: Record<string, unknown>): { promise: Promise<PdfjsDocument>; destroy(): Promise<void> };
}

/** Canvas surface the adapter draws on: `OffscreenCanvas` or a detached `<canvas>`. */
interface RenderCanvas {
  width: number;
  height: number;
  getContext(kind: '2d'): unknown;
}

interface PdfJsRendererOptions {
  readonly loadModule?: () => Promise<PdfjsModule>;
  readonly createCanvas?: (width: number, height: number) => RenderCanvas;
  readonly createBitmap?: (canvas: RenderCanvas) => Promise<ImageBitmap>;
  readonly copyBitmap?: (bitmap: ImageBitmap) => Promise<ImageBitmap>;
  /** NFR-026: pages whose pdf.js state stays warm after a render (the composition root resolves it from the device memory). */
  readonly warmPages?: number;
  /** Base for the relative asset paths in `T:pdf`. */
  readonly baseUri?: string;
  readonly visibility?: PageVisibility;
  /** NFR-028: false keeps pdf.js from decoding pictures with the browser's `ImageDecoder`; absent: pdf.js decides. */
  readonly imageDecoder?: boolean;
}

const NAME_PASSWORD = 'PasswordException';
const NAME_CANCELLED = 'RenderingCancelledException';

function errorName(e: unknown): string {
  return e instanceof Error ? e.name : '';
}

function isAllocationFailure(e: unknown): boolean {
  return e instanceof RangeError || (e instanceof DOMException && e.name === 'QuotaExceededError');
}

function defaultCreateCanvas(width: number, height: number): RenderCanvas {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height) as unknown as RenderCanvas;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function defaultCreateBitmap(canvas: RenderCanvas): Promise<ImageBitmap> {
  return createImageBitmap(canvas as unknown as ImageBitmapSource);
}

function releaseCanvas(canvas: RenderCanvas): void {
  canvas.width = 0;
  canvas.height = 0;
}

export class PdfJsRenderer implements PdfRenderer {
  private readonly loadModule: () => Promise<PdfjsModule>;
  private readonly createCanvas: (width: number, height: number) => RenderCanvas;
  private readonly createBitmap: (canvas: RenderCanvas) => Promise<ImageBitmap>;
  private readonly copyBitmap: (bitmap: ImageBitmap) => Promise<ImageBitmap>;
  private readonly baseUri: string;
  private readonly warmPages: number;
  private readonly visibility: PageVisibility;
  private readonly imageDecoder: boolean;
  private modulePromise: Promise<PdfjsModule> | null = null;

  constructor(options: PdfJsRendererOptions = {}) {
    this.loadModule = options.loadModule ?? (() => import('pdfjs-dist') as unknown as Promise<PdfjsModule>);
    this.createCanvas = options.createCanvas ?? defaultCreateCanvas;
    this.createBitmap = options.createBitmap ?? defaultCreateBitmap;
    this.copyBitmap = options.copyBitmap ?? ((bitmap) => createImageBitmap(bitmap));
    this.baseUri = options.baseUri ?? document.baseURI;
    this.warmPages = options.warmPages ?? TUNABLES.pdf.warmPagesDefault;
    this.visibility = options.visibility ?? documentVisibility();
    this.imageDecoder = options.imageDecoder ?? true;
  }

  async open(bytes: Uint8Array): Promise<Result<PdfDocumentHandle, PdfOpenError>> {
    let pdfjs: PdfjsModule;
    try {
      pdfjs = await this.module();
    } catch {
      return err('unknown');
    }
    try {
      const task = pdfjs.getDocument({
        data: bytes.slice(),
        cMapUrl: this.url(TUNABLES.pdf.cMapUrl),
        cMapPacked: true,
        standardFontDataUrl: this.url(TUNABLES.pdf.standardFontDataUrl),
        wasmUrl: this.url(TUNABLES.pdf.wasmUrl),
        iccUrl: this.url(TUNABLES.pdf.iccUrl),
        // NFR-025: images larger than this are reduced in the worker; the app never needs more than the working resolution of a page.
        canvasMaxAreaInBytes: TUNABLES.pdf.sourceImageMaxBytes,
        ...(this.imageDecoder ? {} : { isImageDecoderSupported: false }),
      });
      const doc = await task.promise;
      if (doc.numPages === 0) {
        await doc.destroy().catch(() => undefined);
        return err('empty');
      }
      return ok(new PdfJsDocumentHandle(doc, this.createCanvas, this.createBitmap, this.warmPages, this.visibility, pdfjs.OPS ?? null, this.copyBitmap));
    } catch (e) {
      return err(errorName(e) === NAME_PASSWORD ? 'encrypted' : 'invalid');
    }
  }

  private module(): Promise<PdfjsModule> {
    this.modulePromise ??= this.loadModule().then((m) => {
      m.GlobalWorkerOptions.workerSrc = this.url(TUNABLES.pdf.workerSrc);
      return m;
    });
    return this.modulePromise;
  }

  private url(path: string): string {
    return new URL(path, this.baseUri).href;
  }
}

interface FoundScan {
  readonly scan: PageScan;
  readonly onlyPicture: boolean;
}

class PdfJsDocumentHandle implements PdfDocumentHandle {
  readonly pageCount: number;
  /** DET-036, DET-037: what was found per page; a page is read again only where its pixels are wanted. */
  private readonly scans = new Map<number, FoundScan | null>();
  /** NFR-026: page numbers (1-based) whose pdf.js state is kept, least recently rendered first. */
  private warm: number[] = [];

  constructor(
    private readonly doc: PdfjsDocument,
    private readonly createCanvas: (width: number, height: number) => RenderCanvas,
    private readonly createBitmap: (canvas: RenderCanvas) => Promise<ImageBitmap>,
    private readonly warmLimit: number,
    private readonly visibility: PageVisibility,
    private readonly ops: Readonly<Record<string, number>> | null,
    private readonly copyBitmap: (bitmap: ImageBitmap) => Promise<ImageBitmap>,
  ) {
    this.pageCount = doc.numPages;
  }

  async getPageInfo(pageIndex: number): Promise<Result<PdfPageInfo, 'unknown'>> {
    try {
      const page = await this.doc.getPage(pageIndex + 1);
      const [x0, y0, x1, y1] = page.view;
      const box: PageBox = { view: [x0, y0, x1, y1], rotate: page.rotate as PageRotation };
      const viewport = page.getViewport({ scale: 1 });
      if (!this.warm.includes(pageIndex + 1)) {
        page.cleanup();
      }
      return ok({ pageIndex, box, width: viewport.width, height: viewport.height });
    } catch {
      return err('unknown');
    }
  }

  async scanImage(pageIndex: number, wantsPixels: (scan: PageScan) => boolean, signal: AbortSignal): Promise<Result<ScanImage | null, PdfRenderError>> {
    if (signal.aborted) {
      return err('cancelled');
    }
    const known = this.scans.get(pageIndex);
    if (known === null) {
      return ok(null);
    }
    if (known && !(known.onlyPicture && wantsPixels(known.scan))) {
      return ok({ scan: known.scan, pixels: null });
    }
    const pageNumber = pageIndex + 1;
    try {
      const page = await this.doc.getPage(pageNumber);
      // a rotated page would need the scan turned with it: such pages are detected as before
      if (page.rotate !== 0 || this.ops === null || !page.getOperatorList) {
        this.scans.set(pageIndex, null);
        return ok(null);
      }
      const list = await page.getOperatorList({ annotationMode: TUNABLES.pdf.annotationModeDisable });
      const scan = findPageScan(list, this.ops, page.view, page.getViewport({ scale: 1 }).width);
      const found = scan && { scan, onlyPicture: showsOnlyPicture(list, this.ops) };
      this.scans.set(pageIndex, found);
      const pixels = found?.onlyPicture && wantsPixels(found.scan) && !signal.aborted ? await this.pixelsOf(page, list) : null;
      if (pixels) {
        if (!this.warm.includes(pageNumber)) {
          page.cleanup(); // the caller has its own copy: the decoded picture is not needed twice
        }
      } else {
        this.markWarm(pageNumber, page); // a render of the page follows: it must not decode the pictures again
      }
      if (signal.aborted) {
        pixels?.close();
        return err('cancelled');
      }
      return ok(found && { scan: found.scan, pixels });
    } catch (e) {
      return err(signal.aborted ? 'cancelled' : isAllocationFailure(e) ? 'out-of-memory' : 'unknown');
    }
  }

  /** DET-037: a copy of the decoded picture, reduced where pdf.js reduced it, or null where it has no bitmap of it. */
  private async pixelsOf(page: PdfjsPage, list: OperatorList): Promise<ImageBitmap | null> {
    const id = pictureIdOf(list, this.ops!);
    const objects = id?.startsWith(SHARED_ID) ? page.commonObjs : page.objs;
    if (id === null || !objects) {
      return null;
    }
    // the callback comes once the object is there; with the list read it is, or follows at once
    const picture = await new Promise<PdfjsPicture | null>((resolve) => objects.get(id, (value) => resolve(value as PdfjsPicture | null)));
    return picture?.bitmap ? this.copyBitmap(picture.bitmap) : null;
  }

  async renderRegion(req: RenderRequest, signal: AbortSignal): Promise<Result<ImageBitmap, PdfRenderError>> {
    if (signal.aborted) {
      return err('cancelled');
    }
    const width = Math.ceil(req.region.width * req.scale);
    const scaleY = req.scaleY ?? req.scale;
    const height = Math.ceil(req.region.height * scaleY);
    // the viewport scales both ways alike; a different scale down is a transform before it
    const stretch = scaleY === req.scale ? {} : { transform: [1, 0, 0, scaleY / req.scale, 0, 0] };
    if (width * height > TUNABLES.resources.maxCanvasPixels) {
      return err('out-of-memory');
    }
    let canvas: RenderCanvas | null = null;
    const pageNumber = req.pageIndex + 1;
    let page: PdfjsPage | null = null;
    try {
      page = await this.doc.getPage(pageNumber);
      if (signal.aborted) {
        return err('cancelled');
      }
      if (req.fresh) {
        // NFR-028: a repeated render of a warm page can draw nothing (pdf.js reuses images it already handed to the canvas): start cold.
        page.cleanup();
        this.warm = this.warm.filter((n) => n !== pageNumber);
      }
      const viewport = page.getViewport({
        scale: req.scale,
        offsetX: -req.region.x * req.scale,
        offsetY: -req.region.y * req.scale,
      });
      for (;;) {
        canvas = this.createCanvas(width, height);
        const context = canvas.getContext('2d');
        if (!context) {
          return err('out-of-memory');
        }
        const params = { canvasContext: context, canvas: null, viewport, annotationMode: TUNABLES.pdf.annotationModeDisable, ...stretch };
        const painted = await this.paint(page, params, signal);
        if (painted === 'done') {
          break;
        }
        releaseCanvas(canvas); // pdf.js does not take a canvas again after a cancelled render
      }
      const bitmap = await this.createBitmap(canvas);
      if (signal.aborted) {
        bitmap.close();
        return err('cancelled');
      }
      this.markWarm(pageNumber, page);
      return ok(bitmap);
    } catch (e) {
      if (page && !this.warm.includes(pageNumber)) {
        page.cleanup(); // a cancelled or failed render of a cold page leaves no pdf.js state behind
      }
      if (signal.aborted || errorName(e) === NAME_CANCELLED) {
        return err('cancelled');
      }
      return err(isAllocationFailure(e) ? 'out-of-memory' : 'unknown');
    } finally {
      if (canvas) {
        releaseCanvas(canvas);
      }
    }
  }

  /**
   * One render of a page. DET-027: pdf.js draws a display render step by step in animation frames, which a hidden page does
   * not get, so a hidden page is rendered with the print intent (its layers as on screen). A display render that the page is
   * hidden during would never finish: it is cancelled and 'hidden' asks for it again. An abort rejects.
   */
  private async paint(page: PdfjsPage, params: PdfjsRenderParams, signal: AbortSignal): Promise<'done' | 'hidden'> {
    const hidden = this.visibility.hidden();
    const task = page.render(hidden ? { ...params, intent: 'print', optionalContentConfigPromise: this.printLayersAsOnScreen() } : params);
    let hiddenMeanwhile = false;
    const stopWatching = hidden
      ? null
      : this.visibility.onHidden(() => {
          hiddenMeanwhile = true;
          task.cancel();
        });
    const onAbort = (): void => task.cancel();
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      await task.promise;
      return 'done';
    } catch (e) {
      if (hiddenMeanwhile && !signal.aborted) {
        return 'hidden';
      }
      throw e;
    } finally {
      stopWatching?.();
      signal.removeEventListener('abort', onAbort);
    }
  }

  /**
   * DET-027: the layer settings for a print render that shows what the screen shows. pdf.js takes only settings made for the
   * intent of the render, so each layer of the print settings is set to its visibility on screen.
   */
  private async printLayersAsOnScreen(): Promise<PdfjsLayers | undefined> {
    const [screen, print] = await Promise.all([
      this.doc.getOptionalContentConfig?.({ intent: 'display' }),
      this.doc.getOptionalContentConfig?.({ intent: 'print' }),
    ]);
    if (screen && print) {
      for (const [id, layer] of screen) {
        print.setVisibility(id, layer.visible, false);
      }
    }
    return print;
  }

  /** NFR-020: all this handle keeps of rendered pages is the pdf.js state of the warm ones. */
  releaseRendered(): void {
    this.releaseWarmPages();
  }

  /** NFR-026: releases the pdf.js state of every warm page. */
  releaseWarmPages(): void {
    const pages = this.warm;
    this.warm = [];
    for (const number of pages) {
      void this.cleanupPage(number);
    }
  }

  /** Remembers a rendered page as the most recent warm one; the pages beyond the limit are cleaned up. */
  private markWarm(pageNumber: number, page: PdfjsPage): void {
    if (this.warmLimit <= 0) {
      page.cleanup();
      return;
    }
    this.warm = [...this.warm.filter((n) => n !== pageNumber), pageNumber];
    while (this.warm.length > this.warmLimit) {
      void this.cleanupPage(this.warm.shift()!);
    }
  }

  private async cleanupPage(pageNumber: number): Promise<void> {
    try {
      (await this.doc.getPage(pageNumber)).cleanup();
    } catch {
      // the document is gone or the page cannot be loaded: nothing left to release
    }
  }

  async destroy(): Promise<void> {
    const pages = this.warm;
    this.warm = [];
    await Promise.all(pages.map((n) => this.cleanupPage(n)));
    try {
      await this.doc.destroy();
    } catch {
      // nothing left to release
    }
  }
}
