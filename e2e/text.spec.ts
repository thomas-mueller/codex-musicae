import { expect, type Page } from '@playwright/test';

import { createPdfWriterApi } from '../src/app/adapters/pdflib/pdf-writer-api';
import { desktopTest } from './support/desktop';
import { PAID_URL } from './support/editions';
import { inkedPixelsNear } from './support/pixels';
import { forceFilePaths, openPdf, qpdfCheck, saveCopyDownload, slideBox, waitForDrawnSlide } from './support/saving';
import { label, scoreBytes, waitForFinalSlideCount } from './support/score';
import { clickMode } from './support/modes';

// Saving and reopening need the paid build.
desktopTest.use({ baseURL: PAID_URL, viewport: { width: 1600, height: 700 } });

const RED: readonly number[] = [0xd3, 0x2f, 0x2f]; // T:annotation.defaultPen.color
const COLOR_TOLERANCE = 40; // glyph edges are anti-aliased
const ROW = 0.25;
const COLUMN = 0.3;
const NAME = 'score.pdf';

const api = createPdfWriterApi();
const textButton = (page: Page) => page.getByRole('button', { name: label('text'), exact: true });
const editor = (page: Page) => page.getByTestId('text-editor');
const penInk = (page: Page) => page.getByTestId('ink-canvas');
const red = (page: Page) => inkedPixelsNear(penInk(page), RED, COLOR_TOLERANCE);

async function openForText(page: Page, bytes: Uint8Array): Promise<void> {
  await forceFilePaths(page);
  await page.goto(PAID_URL);
  await openPdf(page, bytes, NAME);
  await clickMode(page, 'modeAnnotation');
  await waitForFinalSlideCount(page);
  await waitForDrawnSlide(page);
  await textButton(page).click();
  await expect(textButton(page)).toHaveAttribute('aria-pressed', 'true');
}

/** A click on the page where the text of these specs begins, `dx` slide widths further right. */
async function clickPage(page: Page, dx = 0, dy = 0): Promise<void> {
  const slide = await slideBox(page);
  await page.mouse.click(slide.x + slide.width * (COLUMN + dx), slide.y + slide.height * (ROW + dy));
}

async function texts(bytes: Uint8Array): Promise<string[]> {
  const listed = await api.listAnnotations(new Uint8Array(bytes));
  return listed.ok ? listed.value.texts.map((t) => t.note.text) : [];
}

desktopTest('ANN-040 ANN-041 ANN-042 a typed text in two lines is drawn after a click elsewhere, an empty one creates nothing, undo removes it', async ({ page }) => {
  await openForText(page, scoreBytes);
  await clickPage(page);
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type('poco');
  await page.keyboard.press('Enter');
  await page.keyboard.type('rit.');
  await expect(editor(page)).toHaveValue('poco\nrit.');
  await clickPage(page, 0.4, 0.4);
  await expect(editor(page)).not.toBeFocused();
  await expect.poll(() => red(page)).toBeGreaterThan(0);
  await page.getByRole('button', { name: label('undo'), exact: true }).click();
  await expect.poll(() => red(page)).toBe(0);
  await clickPage(page);
  await clickPage(page, 0.4, 0.4); // confirmed empty
  await expect(page.getByRole('button', { name: label('undo'), exact: true })).toHaveAttribute('aria-disabled', 'true');
});

desktopTest('SAV-018 ANN-042 a saved text is a /FreeText that the app reads back and edits again', async ({ page }) => {
  await openForText(page, scoreBytes);
  await clickPage(page);
  await page.keyboard.type('dolce');
  await clickPage(page, 0.4, 0.4);
  const copy = await saveCopyDownload(page);
  qpdfCheck(copy.bytes);
  expect(await texts(copy.bytes)).toEqual(['dolce']);

  await openForText(page, copy.bytes);
  await expect.poll(() => red(page)).toBeGreaterThan(0);
  await clickPage(page, 0.01);
  await expect(editor(page)).toHaveValue('dolce');
  await page.keyboard.type(' e piano');
  await clickPage(page, 0.4, 0.4);
  const second = await saveCopyDownload(page);
  qpdfCheck(second.bytes);
  expect(await texts(second.bytes)).toEqual(['dolce e piano']);
});

desktopTest('ANN-039 the menu of the text tool makes new texts larger', async ({ page }) => {
  await openForText(page, scoreBytes);
  await textButton(page).click({ delay: 800 });
  const sample = page.getByTestId('text-preview');
  await expect(sample).toBeVisible();
  const size = () => sample.evaluate((element) => parseFloat((element as HTMLElement).style.fontSize));
  const before = await size();
  await page.locator('app-text-popup .larger').click();
  await expect.poll(size).toBeGreaterThan(before);
});
