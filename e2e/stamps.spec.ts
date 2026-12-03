import { expect, type Page } from '@playwright/test';

import { createPdfWriterApi } from '../src/app/adapters/pdflib/pdf-writer-api';
import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { PAID_URL } from './support/editions';
import { holdMouseUntil } from './support/long-press';
import { clickMode } from './support/modes';
import { inkedPixelsNear } from './support/pixels';
import { forceFilePaths, openPdf, qpdfCheck, saveCopyDownload, slideBox, waitForDrawnSlide } from './support/saving';
import { label, openScoreInAnnotation, scoreBytes, waitForFinalSlideCount } from './support/score';

desktopTest.use({ viewport: { width: 1600, height: 700 } });

const RED: readonly number[] = [0xd3, 0x2f, 0x2f]; // T:annotation.defaultPen.color
const COLOR_TOLERANCE = 40; // glyph edges are anti-aliased
const ROW = 0.25;
const COLUMN = 0.3;

const api = createPdfWriterApi();
const stampButton = (page: Page) => page.getByRole('button', { name: label('stamp'), exact: true });
const menu = (page: Page) => page.locator('app-stamp-popup');
const red = (page: Page) => inkedPixelsNear(page.getByTestId('ink-canvas'), RED, COLOR_TOLERANCE);
const buttonSymbol = (page: Page) => stampButton(page).locator('app-stamp-glyph');

async function openFile(page: Page, bytes: Uint8Array): Promise<void> {
  await forceFilePaths(page);
  await page.goto(PAID_URL);
  await openPdf(page, bytes, 'score.pdf');
  await clickMode(page, 'modeAnnotation');
  await waitForFinalSlideCount(page);
  await waitForDrawnSlide(page);
}

async function openMenu(page: Page): Promise<void> {
  await holdMouseUntil(stampButton(page), () => expect(menu(page)).toBeVisible());
}

/** A click on the grey beside the slide closes the menu without placing anything. */
async function closeMenu(page: Page): Promise<void> {
  const area = (await page.locator('app-canvas-area .content').boundingBox())!;
  await page.mouse.click(area.x + 3, area.y + area.height / 2);
  await expect(menu(page)).toHaveCount(0);
}

async function place(page: Page, dx = 0): Promise<void> {
  const slide = await slideBox(page);
  await page.mouse.click(slide.x + slide.width * (COLUMN + dx), slide.y + slide.height * ROW);
}

async function symbols(bytes: Uint8Array): Promise<string[]> {
  const listed = await api.listAnnotations(new Uint8Array(bytes));
  return listed.ok ? listed.value.stamps.map((s) => s.note.symbol) : [];
}

// Saving, reopening and the long session of the first two specs need the paid build.
desktopTest.describe('paid', () => {
  desktopTest.use({ baseURL: PAID_URL });

  desktopTest('ANN-032 ANN-036 ANN-047 a stamp from the list is placed on every click, moves into the first menu and shows on the button', async ({ page }) => {
    await openFile(page, scoreBytes);
    await expect(buttonSymbol(page)).toHaveAttribute('data-symbol', TUNABLES.stamps.initial[0]!);
    await stampButton(page).click();
    await openMenu(page);
    await expect(menu(page).locator('.grid button.recent')).toHaveCount(TUNABLES.stamps.recentCount);
    await menu(page).getByRole('button', { name: label('moreStamps'), exact: true }).click();
    await page.getByTestId('stamp-coda').click();
    await expect(menu(page).locator('.grid button.recent')).toHaveCount(TUNABLES.stamps.recentCount);
    await expect(page.getByTestId('stamp-coda')).toHaveCount(0); // not used yet
    await closeMenu(page);
    await place(page);
    await place(page, 0.2);
    await expect.poll(() => red(page)).toBeGreaterThan(0);
    await expect(buttonSymbol(page)).toHaveAttribute('data-symbol', 'coda');
    await openMenu(page);
    await expect(menu(page).locator('.grid button.recent').first()).toHaveAttribute('data-testid', 'stamp-coda');
  });

  desktopTest('SAV-018 placed stamps are /Stamp annotations that the app reads back; undo removes one', async ({ page }) => {
    await openFile(page, scoreBytes);
    await stampButton(page).click();
    await place(page);
    await place(page, 0.2);
    await page.getByRole('button', { name: label('undo'), exact: true }).click();
    const copy = await saveCopyDownload(page);
    qpdfCheck(copy.bytes);
    expect(await symbols(copy.bytes)).toEqual([TUNABLES.stamps.initial[0]]);

    await openFile(page, copy.bytes);
    await expect.poll(() => red(page)).toBeGreaterThan(0);
  });
});

// The default build is the free one.
desktopTest('ANN-035 in the free edition the first menu starts from the tunables again after a restart', async ({ page }) => {
  await openScoreInAnnotation(page);
  await stampButton(page).click();
  await openMenu(page);
  await menu(page).getByRole('button', { name: label('moreStamps'), exact: true }).click();
  await page.getByTestId('stamp-coda').click();
  await closeMenu(page);
  await place(page);
  await expect(buttonSymbol(page)).toHaveAttribute('data-symbol', 'coda');
  await page.reload();
  await openScoreInAnnotation(page);
  await expect(buttonSymbol(page)).toHaveAttribute('data-symbol', TUNABLES.stamps.initial[0]!);
});
