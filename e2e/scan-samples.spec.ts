import { expect, test } from '@playwright/test';

import { openPdfBytes, pageCountOf, runProfile } from './support/corpus';
import { forceFileInput, SCORE_SYSTEMS_PER_PAGE, scoreBytes } from './support/score';
import { DETECTION_TIMEOUT_MS, DOCUMENT_OPEN_TIMEOUT_MS } from './support/timing';
import { clickMode } from './support/modes';

// NFR-028, DET-037, DEC-182: in every engine the pages of a plain scan are made from the samples pdf.js decodes, by OpenCV,
// both for detection and for display. The standard score is such a scan, of 118 million pixels a page.
const DEV_URL = 'http://127.0.0.1:4174';

type Hook = { __cm: { rasterFaults: () => { lost: number; fromScan: number } } };

test('NFR-028 DET-035 DET-037 the standard score is detected and shown from the samples of its scan', async ({ page }) => {
  await forceFileInput(page);
  await page.goto(DEV_URL);
  await openPdfBytes(page, 'score.pdf', scoreBytes);
  await clickMode(page, 'modeAnnotation'); // the app starts in organization mode
  await pageCountOf(page);
  expect(await runProfile(page, 'v1-standard', false, DETECTION_TIMEOUT_MS)).toEqual(SCORE_SYSTEMS_PER_PAGE);
  await expect(page.getByTestId('slide-canvas')).toBeVisible({ timeout: DOCUMENT_OPEN_TIMEOUT_MS });
  const faults = (): Promise<{ lost: number; fromScan: number }> => page.evaluate(() => (globalThis as unknown as Hook).__cm.rasterFaults());
  await expect.poll(async () => (await faults()).fromScan, { timeout: DOCUMENT_OPEN_TIMEOUT_MS }).toBeGreaterThan(0);
  expect((await faults()).lost).toBe(0);
});
