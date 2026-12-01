import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { detectionTool, editDetectionParams, expectDetectionDone, expectDetectionRunning, openDetectionParams, rerunDetection } from './support/detection';
import { PAID_URL } from './support/editions';
import { enterOrganization, forceFileInput, label, openScore, openScoreInOrganization, SCORE_BARS, waitForBars } from './support/score';
import { forceFilePaths, inspect, openPdf, saveCopyDownload } from './support/saving';
import { RERUN_TIMEOUT_MS } from './support/timing';

/** The first page of the standard score holds one system: two of the bars. */
const BARS_OF_PAGE_ONE = 2;
const PAGE_ONE_BOTTOM_BAR = 1;
/** That bar's junction is at a page change (page 2 is empty), so it has a second bar on page 3, and a stop there shows on both. */
const BARS_AT_PAGE_CHANGE = 2;
/** A maximum height in percent that no system of the score stays under: one step of the popup. */
const NO_SYSTEM_HEIGHT = 5;
/** The same as stored: a fraction of the page height. */
const NO_SYSTEM_HEIGHT_RATIO = NO_SYSTEM_HEIGHT / 100;
/** What the popup shows for a stored value. */
const shown = (key: string, value: number): string => String(key === 'dpi' ? value : Math.round(value * 100));
const DEFAULTS = TUNABLES.detection.defaultParams;

const bars = (page: Page) => page.getByTestId('org-bar');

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

  test('DET-025 UIX-013 the choice offers all pages and the current page; a tap elsewhere and Escape change nothing', async ({ page }) => {
    await openScoreInOrganization(page);
    const choice = page.getByTestId('detection-choice');
    await (await detectionTool(page)).click();
    for (const id of ['detect-all', 'detect-page']) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    await expect(page.getByTestId('detect-cancel')).toHaveAttribute('aria-disabled', 'true');
    await expect(choice.getByRole('button')).toHaveCount(3);
    await page.locator('app-organization-viewer').click();
    await expect(choice).toHaveCount(0);
    await (await detectionTool(page)).click();
    await page.keyboard.press('Escape');
    await expect(choice).toHaveCount(0);
    await expectDetectionDone(page);
  });

  test('DET-030 DET-033 a long press opens the five parameters with the values in use', async ({ page }) => {
    await openScoreInOrganization(page);
    await openDetectionParams(page);
    const popup = page.getByTestId('detection-params');
    await expect(popup.locator('input')).toHaveCount(Object.keys(DEFAULTS).length);
    for (const [key, value] of Object.entries(DEFAULTS)) {
      await expect(page.getByTestId(`param-${key}`)).toHaveValue(shown(key, value));
    }
    await page.getByTestId('param-dpi').press('Escape');
    await expect(popup).toHaveCount(0);
  });

  test('DET-030 ORG-049 + and − change a size by 5 %, and the preview on the page follows while the popup is open', async ({ page }) => {
    await openScoreInOrganization(page);
    const preview = page.getByTestId('params-preview');
    await expect(preview).toHaveCount(0);
    await openDetectionParams(page);
    await expect(preview).toHaveCount(1);
    const before = await preview.getAttribute('data-shape');
    const minus = page.getByTestId('param-maxSystemHeight-minus');
    const box = (await minus.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(TUNABLES.layout.minTouchTargetPx - 1);
    await minus.click();
    await expect(page.getByTestId('param-maxSystemHeight')).toHaveValue('95');
    await expect(preview).not.toHaveAttribute('data-shape', before!);
    await page.getByTestId('param-maxSystemHeight-plus').click();
    await expect(preview).toHaveAttribute('data-shape', before!);
    await page.getByTestId('param-dpi').press('Escape');
    await expect(preview).toHaveCount(0);
  });

  test('DET-038 ORG-032 during a run only cancel is active; it ends the run at once and keeps the old results', async ({ page }) => {
    await openScoreInOrganization(page);
    await rerunDetection(page, 'all');
    await expectDetectionRunning(page);
    await (await detectionTool(page)).click();
    for (const id of ['detect-page', 'detect-all']) {
      await expect(page.getByTestId(id)).toHaveAttribute('aria-disabled', 'true');
    }
    await page.getByTestId('detect-cancel').click();
    await expect(page.getByTestId('detection-choice')).toHaveCount(0);
    await expectDetectionDone(page);
    await expect(bars(page)).toHaveCount(SCORE_BARS);
  });

  test('DET-038 cancelling the first detection ends it, and a run over all pages fills the file', async ({ page }) => {
    await forceFileInput(page);
    await page.goto('/');
    await openScore(page);
    await enterOrganization(page); // detection waits while the user is active, so it is still running here
    await expectDetectionRunning(page);
    await (await detectionTool(page)).click();
    await page.getByTestId('detect-cancel').click();
    await expectDetectionDone(page);
    await rerunDetection(page, 'all');
    await expect(bars(page)).toHaveCount(SCORE_BARS, { timeout: RERUN_TIMEOUT_MS });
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
    await expect(page.getByTestId('org-bar-stop-icon')).toHaveCount(BARS_AT_PAGE_CHANGE);
    await editDetectionParams(page, { maxSystemHeight: NO_SYSTEM_HEIGHT });
    await rerunDetection(page, 'page');
    await expect(page.getByTestId('org-bar-stop-icon')).toHaveCount(0, { timeout: RERUN_TIMEOUT_MS });
    await undo(page);
    await expect(page.getByTestId('org-bar-stop-icon')).toHaveCount(BARS_AT_PAGE_CHANGE);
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
