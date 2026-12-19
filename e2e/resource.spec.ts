import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { TUNABLES } from '../src/config/tunables';
import { scoreBytes } from './support/score';
import { DETECTION_TIMEOUT_MS, scaled } from './support/timing';

const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { a11y: Record<string, string> };
const DEV_URL = 'http://127.0.0.1:4174';
const SMALLEST_BUCKET_GB = 1;
const OPEN_COUNT = 12;
const CYCLES = 25;
const FILE_CHOOSER_TIMEOUT_MS = 15_000; // fail fast with a clear error instead of hanging until the test timeout
const RESOURCE_TEST_TIMEOUT_MS = scaled(240_000); // 12 renders of a 1000 dpi scan on a slow CI runner with the unoptimized dev build

test.use({ viewport: { width: 1280, height: 800 } });
// Desktop Chromium only: the Chromium device projects (phone, tablet) emulate touch and a high pixel ratio,
// so rendering 12 pages there is far slower and says nothing more about the cache budget.
test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName !== 'chromium' || testInfo.project.name !== 'chromium', 'resource checks run on desktop Chromium only');
});
test.setTimeout(RESOURCE_TEST_TIMEOUT_MS);

interface Probe {
  totalBytes: number;
  budgetBytes: number;
}

const probe = (page: Page): Promise<Probe> =>
  page.evaluate(() => {
    const hook = (globalThis as unknown as { __cm?: { cache: Probe } }).__cm;
    return { totalBytes: hook?.cache.totalBytes ?? -1, budgetBytes: hook?.cache.budgetBytes ?? -1 };
  });

async function prepare(page: Page, url: string): Promise<void> {
  await page.addInitScript((gb) => {
    delete (globalThis as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker;
    Object.defineProperty(globalThis.navigator, 'deviceMemory', { value: gb, configurable: true });
  }, SMALLEST_BUCKET_GB);
  await page.goto(url);
}

async function openCopy(page: Page, name: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
  await page.getByRole('button', { name: en.a11y['openFile'] as string, exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: 'application/pdf', buffer: scoreBytes });
  // With other tests running beside this one, a page of the unoptimized build can take far longer than the default wait.
  await expect(page.locator('app-organization-viewer canvas[style*="visibility: visible"]').first()).toBeVisible({ timeout: DETECTION_TIMEOUT_MS });
}

test.describe('development build with the debug hook', () => {
  test('NFR-004 NFR-009 the bitmap cache never exceeds its budget while many PDFs are open', async ({ page }) => {
    await prepare(page, DEV_URL);
    const budget = TUNABLES.resources.cacheBudgetByDeviceMemoryGb[SMALLEST_BUCKET_GB];
    for (let i = 0; i < OPEN_COUNT; i++) {
      await openCopy(page, `score-${i}.pdf`);
      const { totalBytes, budgetBytes } = await probe(page);
      expect(budgetBytes).toBe(budget);
      expect(totalBytes).toBeLessThanOrEqual(budgetBytes);
    }
    // the cache fills when the first tile is rendered; on a busy machine the probe can come before it
    await expect.poll(async () => (await probe(page)).totalBytes, { timeout: DETECTION_TIMEOUT_MS }).toBeGreaterThan(0);
    const { totalBytes, budgetBytes } = await probe(page);
    expect(totalBytes).toBeLessThanOrEqual(budgetBytes);
    for (let i = 0; i < OPEN_COUNT; i++) {
      await page.getByRole('button', { name: en.a11y['closeTab'] as string }).click();
    }
    await expect(page.locator('app-file-item')).toHaveCount(0);
    expect((await probe(page)).totalBytes).toBe(0);
  });

  test('NFR-004 NFR-009 opening and closing a PDF repeatedly stays within budget without page errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await prepare(page, DEV_URL);
    for (let i = 0; i < CYCLES; i++) {
      await openCopy(page, `cycle-${i}.pdf`);
      const { totalBytes, budgetBytes } = await probe(page);
      expect(totalBytes).toBeLessThanOrEqual(budgetBytes);
      await page.getByRole('button', { name: en.a11y['closeTab'] as string }).click();
      await expect(page.locator('app-file-item')).toHaveCount(0);
    }
    expect((await probe(page)).totalBytes).toBe(0);
    expect(errors).toEqual([]);
  });
});

test('GEN-005 the production build carries no debug hook', async ({ page }) => {
  await prepare(page, '/');
  expect(await page.evaluate(() => '__cm' in globalThis)).toBe(false);
});
