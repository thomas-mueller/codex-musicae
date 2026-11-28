import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { detectionTool, editDetectionParams, openDetectionParams, rerunDetection } from './support/detection';
import { enterOrganization, label, openScore, openScoreInOrganization, SCORE_BARS, waitForBars } from './support/score';
import { forceFilePaths, inspect, openPdf, saveCopyDownload } from './support/saving';
import { RERUN_TIMEOUT_MS } from './support/timing';

/** The first page of the standard score holds one system: two of the bars. */
const BARS_OF_PAGE_ONE = 2;
const PAGE_ONE_BOTTOM_BAR = 1;
/** A maximum height no system of the score stays under. */
const NO_SYSTEM_HEIGHT = 0.01;
const DEFAULTS = TUNABLES.detection.defaultParams;

const bars = (page: Page) => page.getByTestId('org-bar');
const progress = (page: Page) => page.getByTestId('detection-progress');

async function undo(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: label('undo'), exact: true });
  if (!(await button.isVisible())) {
    await page.getByLabel(label('orgFab'), { exact: true }).click();
  }
  await button.click();
}

test('@smoke DET-025 DET-026 DET-030 DET-031 a maximum height from the popup, run on the current page, removes its system; undo restores it', async ({ page }) => {
  await openScoreInOrganization(page);
  await editDetectionParams(page, { maxSystemHeight: NO_SYSTEM_HEIGHT });
  await rerunDetection(page, 'page');
  await expect(bars(page)).toHaveCount(SCORE_BARS - BARS_OF_PAGE_ONE, { timeout: RERUN_TIMEOUT_MS });
  await undo(page);
  await expect(bars(page)).toHaveCount(SCORE_BARS);
});

test.describe('wide screens', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('DET-025 UIX-013 the choice offers all pages, the current page and cancel; cancel and Escape change nothing', async ({ page }) => {
    await openScoreInOrganization(page);
    const choice = page.getByTestId('detection-choice');
    await (await detectionTool(page)).click();
    for (const id of ['detect-all', 'detect-page', 'detect-cancel']) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    await page.getByTestId('detect-cancel').click();
    await expect(choice).toHaveCount(0);
    await (await detectionTool(page)).click();
    await page.keyboard.press('Escape');
    await expect(choice).toHaveCount(0);
    await expect(progress(page)).toHaveCount(0);
  });

  test('DET-030 DET-033 a long press opens the five parameters with the values in use', async ({ page }) => {
    await openScoreInOrganization(page);
    await openDetectionParams(page);
    const popup = page.getByTestId('detection-params');
    await expect(popup.locator('input')).toHaveCount(Object.keys(DEFAULTS).length);
    for (const [key, value] of Object.entries(DEFAULTS)) {
      await expect(page.getByTestId(`param-${key}`)).toHaveValue(String(value));
    }
    await page.getByTestId('param-dpi').press('Escape');
    await expect(popup).toHaveCount(0);
  });

  test('DET-029 a short click while detection runs is ignored; the parameters still open', async ({ page }) => {
    await openScoreInOrganization(page);
    await rerunDetection(page, 'all');
    await expect(progress(page)).toBeVisible();
    await (await detectionTool(page)).click();
    await expect(page.getByTestId('detection-choice')).toHaveCount(0);
    await openDetectionParams(page);
    await expect(page.getByTestId('detection-params')).toBeVisible();
  });

  test('DET-031 changed parameters change the results of a run over all pages', async ({ page }) => {
    await openScoreInOrganization(page);
    await editDetectionParams(page, { maxSystemHeight: NO_SYSTEM_HEIGHT });
    await rerunDetection(page, 'all');
    await expect(bars(page)).toHaveCount(0, { timeout: RERUN_TIMEOUT_MS });
  });

  test('MRK-014 DET-026 a page rerun that changes the count deletes the marks of the page, and undo brings them back', async ({ page }) => {
    await openScoreInOrganization(page);
    await bars(page).nth(PAGE_ONE_BOTTOM_BAR).click();
    await page.getByTestId('selection-chip').getByTestId('chip-stop').click();
    await expect(page.getByTestId('org-bar-stop-icon')).toHaveCount(1);
    await editDetectionParams(page, { maxSystemHeight: NO_SYSTEM_HEIGHT });
    await rerunDetection(page, 'page');
    await expect(page.getByTestId('org-bar-stop-icon')).toHaveCount(0, { timeout: RERUN_TIMEOUT_MS });
    await undo(page);
    await expect(page.getByTestId('org-bar-stop-icon')).toHaveCount(1);
  });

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
    expect(saved.detection.pages.map((p) => p.params)).toEqual([{ ...DEFAULTS, maxSystemHeight: NO_SYSTEM_HEIGHT }, undefined, undefined, undefined, undefined]);

    await page.goto('/');
    await openPdf(page, copy.bytes, copy.name);
    await enterOrganization(page);
    await waitForBars(page, SCORE_BARS - BARS_OF_PAGE_ONE);
    await openDetectionParams(page);
    await expect(page.getByTestId('param-maxSystemHeight')).toHaveValue(String(NO_SYSTEM_HEIGHT));
  });
});
