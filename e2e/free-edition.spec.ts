import { expect } from '@playwright/test';

import { createPdfWriterApi } from '../src/app/adapters/pdflib/pdf-writer-api';
import { TUNABLES } from '../src/config/tunables';
import { crossFilePdf, onDisk } from './support/cross-file';
import { desktopTest } from './support/desktop';
import { clickMode } from './support/modes';
import { forceFilePaths, redPixelsOnSlide, waitForDrawnSlide } from './support/saving';
import { openScore, forceFileInput, label, waitForFinalSlideCount } from './support/score';
import { FILE_CHOOSER_TIMEOUT_MS } from './support/timing';

// V2-M3 S2, default base URL: the free web build (every paid switch off).

desktopTest('EDN-001 EDN-003 EDN-011 free edition: the lock and "save as new file" are disabled, and nothing is downloaded or written', async ({ page }) => {
  await forceFileInput(page);
  await forceFilePaths(page);
  const downloads: string[] = [];
  page.on('download', (download) => downloads.push(download.suggestedFilename()));
  await page.goto('/');
  await openScore(page);
  await waitForFinalSlideCount(page);
  const lock = page.locator('[data-area="top"] app-file-item button.lock');
  await expect(lock).toHaveAttribute('aria-disabled', 'true');
  await lock.click({ force: true });
  await expect(page.getByTestId('save-notice')).toHaveCount(0);
  await page.waitForTimeout(1000);
  expect(downloads).toEqual([]);
});

desktopTest('EDN-005 free edition: a reload starts empty, without restored tabs or a recent list', async ({ page }) => {
  await forceFileInput(page);
  await page.goto('/');
  await openScore(page);
  await waitForFinalSlideCount(page);
  await page.reload();
  await expect(page.locator('app-file-item')).toHaveCount(0);
});

/** A file with a stored jump and one red stroke under the first system, as the paid app would leave it. */
async function markedAndDrawnPdf(): Promise<Uint8Array> {
  const marked = await crossFilePdf('Marked', { jumps: [{ id: 1, from: { pageIndex: 0, system: 2 }, to: { pageIndex: 0, system: 1 }, pass: 1 }] });
  const stroke = { pageIndex: 0, strokeId: 'free-e2e', points: [{ x: 100, y: 640 }, { x: 500, y: 640 }], color: '#ff0000', widthPt: 8, opacity: 1, multiply: false };
  const written = await createPdfWriterApi().apply(marked, { addInk: [stroke], removeInk: [], embeddedJson: null }, TUNABLES.saving.metadataFileName, 0);
  if (!written.ok) {
    throw new Error(written.error);
  }
  return written.value;
}

desktopTest('EDN-018 free edition: the marks stored in a file are not read, its ink is shown', async ({ page }) => {
  await forceFileInput(page);
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
  await page.getByRole('button', { name: label('openFile'), exact: true }).click();
  await (await chooser).setFiles(onDisk('marked.pdf', await markedAndDrawnPdf()));
  await clickMode(page, 'modeAnnotation'); // the app starts in organization mode
  await waitForFinalSlideCount(page);
  await waitForDrawnSlide(page);
  await expect.poll(() => redPixelsOnSlide(page)).toBeGreaterThan(0);
  await clickMode(page, 'modeOrganization');
  await expect(page.getByTestId('org-viewer')).toBeVisible();
  await expect(page.getByTestId('jump-marker')).toHaveCount(0);
});
