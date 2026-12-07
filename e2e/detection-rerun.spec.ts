import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { detectionTool, editDetectionParams, expectDetectionDone, expectDetectionRunning, openDetectionParams, rerunDetection } from './support/detection';
import { PAID_URL } from './support/editions';
import { enterOrganization, label, openScore, openScoreInOrganization, SCORE_BARS, waitForBars } from './support/score';
import { forceFilePaths, inspect, openPdf, saveCopyDownload } from './support/saving';
import { RERUN_TIMEOUT_MS, RETRY_TIMEOUT_MS } from './support/timing';
import { openTools } from './support/overlays';

/** The first page of the standard score holds one system: two of the bars. */
const BARS_OF_PAGE_ONE = 2;
/** That bar's junction is at a page change (page 2 is empty): the stop line shows on the page of its system only. */
/** A maximum height in percent that no system of the score stays under: one step of the popup. */
const NO_SYSTEM_HEIGHT = 5;
/** The same as stored: a fraction of the page height. */
const NO_SYSTEM_HEIGHT_RATIO = NO_SYSTEM_HEIGHT / 100;
/** What the popup shows for a stored value. */
const DEFAULTS = TUNABLES.detection.defaultParams;

const bars = (page: Page) => page.getByTestId('org-bar');

async function undo(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: label('undo'), exact: true }).first(); // one in each tool strip
  // a sheet that is closing still shows its tools for a moment: look again until the button stays
  await expect(async () => {
    if (!(await button.isVisible())) {
      await openTools(page, 'orgFab');
    }
    await expect(button).toBeVisible({ timeout: RETRY_TIMEOUT_MS });
  }).toPass();
  await button.click();
}

test('@smoke DET-039 DET-026 DET-030 DET-031 a maximum height from the popup, run on the current page, removes its system; undo restores it', async ({ page }) => {
  await openScoreInOrganization(page);
  await editDetectionParams(page, { maxSystemHeight: NO_SYSTEM_HEIGHT });
  await rerunDetection(page, 'page');
  await expect(bars(page)).toHaveCount(SCORE_BARS - BARS_OF_PAGE_ONE, { timeout: RERUN_TIMEOUT_MS });
  await undo(page);
  await expect(bars(page)).toHaveCount(SCORE_BARS);
});

test.describe('wide screens', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('DET-038 DET-040 ORG-064 during a run its tool cancels and the other is disabled; the old results stay', async ({ page }) => {
    await openScoreInOrganization(page);
    await rerunDetection(page, 'all');
    await expectDetectionRunning(page);
    await expect(page.getByTestId('detect-line')).toBeVisible();
    const all = await detectionTool(page, 'all');
    await expect(all).toHaveAccessibleName(label('detectCancel'));
    await expect(await detectionTool(page, 'page')).toHaveAttribute('aria-disabled', 'true');
    await all.click();
    await expectDetectionDone(page);
    await expect(bars(page)).toHaveCount(SCORE_BARS);
  });
});

test.describe('wide screens, paid edition (saving)', () => {
  test.use({ viewport: { width: 1280, height: 800 }, baseURL: PAID_URL });

  test('SAV-019 DET-030 the parameters of a rerun page are saved with the file and shown again after opening it', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the saved file is read back on desktop Chromium');
    await forceFilePaths(page);
    await page.goto('/');
    await openScore(page);
    await enterOrganization(page);
    await waitForBars(page);
    await editDetectionParams(page, { maxSystemHeight: NO_SYSTEM_HEIGHT });
    await rerunDetection(page, 'page');
    await expect(bars(page)).toHaveCount(SCORE_BARS - BARS_OF_PAGE_ONE, { timeout: RERUN_TIMEOUT_MS });
    const copy = await saveCopyDownload(page);
    const saved = JSON.parse((await inspect(copy.bytes)).json ?? '{}') as { detection: { params: unknown; pages: { params?: unknown }[] } };
    expect(saved.detection.params).toEqual(DEFAULTS);
    expect(saved.detection.pages.map((p) => p.params)).toEqual([{ ...DEFAULTS, maxSystemHeight: NO_SYSTEM_HEIGHT_RATIO }, undefined, undefined, undefined, undefined]);

    await page.goto('/');
    await openPdf(page, copy.bytes, copy.name);
    await enterOrganization(page);
    await waitForBars(page, SCORE_BARS - BARS_OF_PAGE_ONE);
    await openDetectionParams(page);
    await expect(page.getByTestId('param-maxSystemHeight')).toHaveValue(String(NO_SYSTEM_HEIGHT));
  });
});
