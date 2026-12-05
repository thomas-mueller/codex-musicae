import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { expectDetectionDone } from './support/detection';
import { enterOrganization, openScore, SCORE_BARS, SCORE_PAGES } from './support/score';
import { clickMode } from './support/modes';
import { DETECTION_TIMEOUT_MS, scaled } from './support/timing';

const DEV_URL = 'http://127.0.0.1:4174';
const LONG_TASK_LIMIT_MS = scaled(TUNABLES.budgets.drawingMaxLongTaskMs); // the budget of the owner (V2-M2: real scans, 2000 ms); a shared CI runner stalls the main thread more often
const KEEP_ACTIVE_MS = 100; // pointer events at this interval keep detection paused (DET-017)
const SCROLL_SETTLE_MS = scaled(600);
const LAST_PAGE_INDEX = SCORE_PAGES - 1;
const OPENCV_ASSET = '/assets/opencv/opencv.js';
const DARK_MAX = 200; // 0..255: the staff lines of the scan are thin and grey once the page is shown at fit-page
const RGBA = 4;
/** A staff line spans most of the system width. */
const LINE_SHARE = 0.2;
/** Rows with dark pixels over a good part of the width on a page of the standard score: far more than this when the tile is really rendered. */
const MIN_LINE_ROWS = 10;

/** The most rows with staff-line pixels in one rendered page tile. */
const staffLineRows = async (page: Page): Promise<number> =>
  Math.max(
    ...(await page.locator('app-page-tiles canvas').evaluateAll(
      (canvases, { darkMax, stride, share }) =>
        (canvases as HTMLCanvasElement[]).map((canvas) => {
          const context = canvas.getContext('2d');
          if (!context || canvas.width === 0 || canvas.height === 0) {
            return 0;
          }
          const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
          let lineRows = 0;
          for (let y = 0; y < canvas.height; y++) {
            let dark = 0;
            for (let x = 0; x < canvas.width; x++) {
              if (data[(y * canvas.width + x) * stride]! < darkMax && data[(y * canvas.width + x) * stride + 3]! > 0) {
                dark++;
              }
            }
            if (dark >= canvas.width * share) {
              lineRows++;
            }
          }
          return lineRows;
        }),
      { darkMax: DARK_MAX, stride: RGBA, share: LINE_SHARE },
    )),
  );

test.use({ viewport: { width: 1280, height: 800 } });
test.beforeEach(async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium' || testInfo.project.name !== 'chromium', 'detection run checked on desktop Chromium');
  await page.addInitScript(() => {
    delete (globalThis as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker;
  });
});

test('ORG-008 ORG-032 DET-019 DET-002 ORG-001 the standard score is detected in the background: bars, counter, rendered pages, no long task and nothing logged', async ({ page }) => {
  const logged: string[] = [];
  page.on('console', (message) => logged.push(`${message.type()}: ${message.text()}`));
  page.on('pageerror', (error) => logged.push(error.message));
  await page.addInitScript(() => {
    const store = ((globalThis as unknown as { __longTasks: number[] }).__longTasks = []);
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) store.push(entry.duration);
    }).observe({ type: 'longtask', buffered: true });
  });
  await page.goto('/');
  await clickMode(page, 'modeOrganization');
  await page.evaluate(() => ((globalThis as unknown as { __longTasks: number[] }).__longTasks.length = 0));
  const opencv = page.waitForResponse((response) => response.url().endsWith(OPENCV_ASSET), { timeout: DETECTION_TIMEOUT_MS });
  await openScore(page);
  expect((await opencv).ok()).toBe(true); // detection started by itself after opening
  await enterOrganization(page);
  await expect(page.getByTestId('org-bar')).toHaveCount(SCORE_BARS, { timeout: DETECTION_TIMEOUT_MS });
  await expectDetectionDone(page);
  await expect(page.getByTestId('org-bar-provisional')).toHaveCount(0);
  const longTasks = await page.evaluate(() => (globalThis as unknown as { __longTasks: number[] }).__longTasks);
  expect(longTasks.filter((duration) => duration > LONG_TASK_LIMIT_MS)).toEqual([]);
  expect(await staffLineRows(page)).toBeGreaterThanOrEqual(MIN_LINE_ROWS);
  expect(logged).toEqual([]);
});

test.describe('development build with the debug hook', () => {
  test('DET-021 scrolling to the last page right after opening makes it the first page processed', async ({ page }) => {
    await page.addInitScript((everyMs) => {
      // Keeps the user "active" so detection stays paused until the test releases it.
      (globalThis as unknown as { __keepActive: unknown }).__keepActive = globalThis.setInterval(
        () => globalThis.dispatchEvent(new Event('pointermove')),
        everyMs,
      );
    }, KEEP_ACTIVE_MS);
    await page.goto(DEV_URL);
    await openScore(page);
    await enterOrganization(page);
    const viewer = page.getByTestId('org-viewer');
    await expect(page.getByTestId(`org-page-${LAST_PAGE_INDEX}`)).toBeAttached();
    await viewer.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await page.waitForTimeout(SCROLL_SETTLE_MS);
    await page.evaluate(() => clearInterval((globalThis as unknown as { __keepActive: number }).__keepActive));
    await expect
      .poll(() => page.evaluate(() => (globalThis as unknown as { __cm: { startedOrder: () => number[] } }).__cm.startedOrder().length), {
        timeout: DETECTION_TIMEOUT_MS,
      })
      .toBeGreaterThan(0);
    const order = await page.evaluate(() => (globalThis as unknown as { __cm: { startedOrder: () => number[] } }).__cm.startedOrder());
    expect(order[0]).toBe(LAST_PAGE_INDEX);
  });
});
