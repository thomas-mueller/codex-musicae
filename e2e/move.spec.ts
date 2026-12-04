import { expect, test, type Page } from '@playwright/test';

import { createPdfWriterApi } from '../src/app/adapters/pdflib/pdf-writer-api';
import { selectTextTool } from './support/annotations';
import { desktopTest } from './support/desktop';
import { PAID_URL } from './support/editions';
import { clickMode } from './support/modes';
import { forceFilePaths, openPdf, qpdfCheck, saveCopyDownload, slideBox, waitForDrawnSlide } from './support/saving';
import { label, scoreBytes, waitForFinalSlideCount } from './support/score';

// Saving needs the paid build.
test.use({ baseURL: PAID_URL, viewport: { width: 1600, height: 700 } });

const ROW = 0.25;
const TEXT_AT = 0.3;
const STAMP_AT = 0.6;
const MOVE = 0.1;
const DRAG_STEPS = 10;

const api = createPdfWriterApi();
const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });

async function open(page: Page): Promise<void> {
  await forceFilePaths(page);
  await page.goto(PAID_URL);
  await openPdf(page, scoreBytes, 'score.pdf');
  await clickMode(page, 'modeAnnotation');
  await waitForFinalSlideCount(page);
  await waitForDrawnSlide(page);
}

async function pointOf(page: Page, x: number, y = ROW): Promise<{ x: number; y: number }> {
  const slide = await slideBox(page);
  return { x: slide.x + slide.width * x, y: slide.y + slide.height * y };
}

async function click(page: Page, x: number, y = ROW): Promise<void> {
  const at = await pointOf(page, x, y);
  await page.mouse.click(at.x, at.y);
}

async function dragFrom(page: Page, x: number): Promise<void> {
  const from = await pointOf(page, x);
  const to = await pointOf(page, x, ROW + MOVE);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: DRAG_STEPS });
  await page.mouse.up();
}

/** What a saved copy holds: each text and stamp with the height of its place. */
async function saved(page: Page): Promise<{ id: string; y: number }[]> {
  const copy = await saveCopyDownload(page);
  qpdfCheck(copy.bytes);
  const listed = await api.listAnnotations(new Uint8Array(copy.bytes));
  return listed.ok ? [...listed.value.texts, ...listed.value.stamps].map(({ note }) => ({ id: note.id, y: note.at.y })) : [];
}

desktopTest('ANN-051 ANN-045 ANN-014 a text and a stamp are moved by dragging, the eraser removes both, undo brings them back', async ({ page }) => {
  await open(page);
  await selectTextTool(page);
  await click(page, TEXT_AT);
  await page.keyboard.type('dolce');
  await click(page, 0.9, 0.9);
  await button(page, 'stamp').click();
  await click(page, STAMP_AT);
  const before = await saved(page);
  expect(before).toHaveLength(2);

  await dragFrom(page, STAMP_AT);
  await button(page, 'text').click();
  await dragFrom(page, TEXT_AT + 0.01);
  const moved = await saved(page);
  expect(moved).toHaveLength(2); // moved, not copied
  for (const [i, annotation] of moved.entries()) {
    expect(annotation.y).toBeLessThan(before[i]!.y); // user space: lower on the page is smaller
  }

  await button(page, 'eraser').click();
  const from = await pointOf(page, TEXT_AT, ROW + MOVE);
  const to = await pointOf(page, STAMP_AT, ROW + MOVE);
  await page.mouse.move(from.x - 5, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: DRAG_STEPS * 3 });
  await page.mouse.up();
  expect(await saved(page)).toEqual([]);
  await button(page, 'undo').click();
  expect(await saved(page)).toHaveLength(2);
});
