import { readFileSync } from 'node:fs';

import { expect, type Locator, type Page } from '@playwright/test';

import { createPdfWriterApi } from '../../src/app/adapters/pdflib/pdf-writer-api';
import { PAID_URL } from './editions';
import { holdMouseUntil } from './long-press';
import { forceFilePaths, openPdf, pageBox, qpdfCheck, saveCopyDownload, waitForDrawnPage } from './saving';
import { label, scoreBytes, waitForFinalSlideCount } from './score';

/** What the annotation specs share. They need the paid build: saving and the settings. */
const api = createPdfWriterApi();
/** The height on the first page where these specs annotate. */
export const ROW = 0.25;
/** How far inside the canvas area the grey beside the page is clicked. */
const EDGE_PX = 3;
const RGBA = 4;

export const button = (page: Page, key: string): Locator => page.getByRole('button', { name: label(key), exact: true });

export async function openPaid(page: Page, bytes: Uint8Array | Buffer = scoreBytes): Promise<void> {
  await forceFilePaths(page);
  await page.goto(PAID_URL);
  await openPdf(page, bytes, 'score.pdf');
  await waitForFinalSlideCount(page);
  await waitForDrawnPage(page);
}

/** The screen position at fractions of the first page. */
export async function at(page: Page, x: number, y = ROW): Promise<{ x: number; y: number }> {
  const sheet = await pageBox(page);
  return { x: sheet.x + sheet.width * x, y: sheet.y + sheet.height * y };
}

export async function clickPage(page: Page, x: number, y = ROW): Promise<void> {
  const point = await at(page, x, y);
  await page.mouse.click(point.x, point.y);
}

/** The annotation layers of the first page that has them: the pen with text and stamps, and the highlighter. */
export const inkLayer = (page: Page): Locator => page.locator('.annotations:not(.highlighter) app-page-annotations canvas').first();
export const highlighterLayer = (page: Page): Locator => page.locator('.annotations.highlighter app-page-annotations canvas').first();

/** A saved copy, checked with qpdf, and the annotations the app reads from it. */
export async function savedCopy(page: Page) {
  const copy = await saveCopyDownload(page);
  qpdfCheck(copy.bytes);
  const listed = await api.listAnnotations(new Uint8Array(copy.bytes));
  if (!listed.ok) {
    throw new Error(listed.error);
  }
  return { bytes: copy.bytes, ...listed.value };
}

/** Picks the text tool and waits for its input: a tap before it is there is lost. */
export async function selectTextTool(page: Page): Promise<void> {
  await button(page, 'text').click();
  await expect(page.getByTestId('text-editor')).toBeAttached();
}

/** Opens a tool's menu by a long press on its button. */
export async function openToolMenu(page: Page, key: string, menu: 'app-tool-popup' | 'app-text-popup' | 'app-stamp-popup'): Promise<void> {
  await holdMouseUntil(button(page, key), () => expect(page.locator(menu)).toBeVisible());
}

/** A click on the grey beside the page closes a menu without annotating. */
export async function closeToolMenu(page: Page): Promise<void> {
  // after a pick in the full list of stamps: until the list is gone on screen, it can lie under the click
  await expect(page.getByTestId('stamp-list')).toHaveCount(0);
  const area = (await page.locator('app-canvas-area .content').boundingBox())!;
  await page.mouse.click(area.x + EDGE_PX, area.y + area.height / 2);
  await expect(page.locator('app-text-popup, app-stamp-popup, app-tool-popup')).toHaveCount(0);
}

const PDFJS_ORIGIN = 'http://pdfjs.test';
const PDFJS = 'node_modules/pdfjs-dist';

export interface Region {
  readonly pageIndex: number;
  /** [x0, y0, x1, y1] in PDF user space. */
  readonly rect: readonly number[];
}

/**
 * How many pixels of each region pdf.js draws differently with the annotations than without them: above zero where it shows
 * an annotation. pdf.js is served from node_modules on an origin of its own, so the app has no part in it.
 */
export async function pdfjsAnnotationPixels(page: Page, bytes: Uint8Array | Buffer, regions: readonly Region[]): Promise<number[]> {
  const reader = await page.context().newPage();
  await reader.route(`${PDFJS_ORIGIN}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') {
      await route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
      return;
    }
    const [, folder, file] = path.split('/');
    const directory = folder === 'lib' ? `${PDFJS}/legacy/build` : `${PDFJS}/${folder}`;
    await route.fulfill({ contentType: file?.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream', body: readFileSync(`${directory}/${file}`) });
  });
  await reader.goto(`${PDFJS_ORIGIN}/`);
  const counts = await reader.evaluate(
    async ({ data, wanted, rgba }) => {
      const library = '/lib/pdf.mjs';
      const pdfjs = await import(library);
      pdfjs.GlobalWorkerOptions.workerSrc = '/lib/pdf.worker.mjs';
      const document_ = await pdfjs.getDocument({
        data: Uint8Array.from(globalThis.atob(data), (c) => c.charCodeAt(0)),
        standardFontDataUrl: '/standard_fonts/',
        wasmUrl: '/wasm/',
      }).promise;
      const result: number[] = [];
      for (const { pageIndex, rect } of wanted) {
        const page_ = await document_.getPage(pageIndex + 1);
        const viewport = page_.getViewport({ scale: 1 });
        const render = async (annotationMode: number) => {
          const canvas = globalThis.document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          await page_.render({ canvas, viewport, annotationMode }).promise;
          return canvas.getContext('2d')!;
        };
        const [x0, y0, x1, y1] = rect;
        const [ax, ay] = viewport.convertToViewportPoint(x0, y0);
        const [bx, by] = viewport.convertToViewportPoint(x1, y1);
        const box = [Math.floor(Math.min(ax, bx)), Math.floor(Math.min(ay, by)), Math.ceil(Math.abs(bx - ax)) + 1, Math.ceil(Math.abs(by - ay)) + 1] as const;
        const shown = (await render(pdfjs.AnnotationMode.ENABLE)).getImageData(...box).data;
        const plain = (await render(pdfjs.AnnotationMode.DISABLE)).getImageData(...box).data;
        let different = 0;
        for (let i = 0; i < shown.length; i += rgba) {
          if (shown[i] !== plain[i] || shown[i + 1] !== plain[i + 1] || shown[i + 2] !== plain[i + 2]) {
            different++;
          }
        }
        result.push(different);
      }
      return result;
    },
    { data: Buffer.from(bytes).toString('base64'), wanted: regions, rgba: RGBA },
  );
  await reader.close();
  return counts;
}
