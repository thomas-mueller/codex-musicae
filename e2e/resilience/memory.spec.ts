import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

import { currentName, switchTo } from '../support/files';
import { forceFileInput, label } from '../support/score';
import { DOCUMENT_OPEN_TIMEOUT_MS, FILE_CHOOSER_TIMEOUT_MS, scaled } from '../support/timing';
import { waitForDrawnPage } from '../support/saving';
import { DEVICE_CLASSES } from '../support/device-classes';
import { throttleCpu } from '../support/long-tasks';

// V2-M6 S3, V2-M18 S3: many real PDFs, one after another, in a browser with a small JavaScript heap on the weakest tablet class (small screen, 6x slower
// CPU, 512 MB heap, one gigabyte of device memory). NFR-020, FIL-031, R-1n, TST-021.

const DEV_URL = 'http://127.0.0.1:4174'; // the development build: the only one with the debug hook
const OPEN_FILES = 40; // TST-021
const SMALLEST_BUCKET_GB = 1;
const WEAK_TABLET = DEVICE_CLASSES['tablet-small-old'];
const TEST_TIMEOUT_MS = scaled(1_800_000); // 40 files at a sixth of the CPU

test.use({
  viewport: WEAK_TABLET.viewport,
  deviceScaleFactor: WEAK_TABLET.pixelRatio,
  launchOptions: { args: [`--js-flags=--max-old-space-size=${WEAK_TABLET.heapMb}`] },
});

/** The real PDFs at hand: the committed ones and the downloaded corpus (`npm run corpus`), the many-pages file included. */
function realPdfs(): Buffer[] {
  return ['e2e/corpus/real', 'e2e/corpus/cache']
    .filter((folder) => existsSync(folder))
    .flatMap((folder) => readdirSync(folder).filter((name) => name.endsWith('.pdf')).map((name) => readFileSync(join(folder, name))));
}

interface Rendered {
  readonly name: string;
  readonly active: boolean;
  readonly cacheBytes: number;
  readonly rasterBytes: number;
}

const rendered = (page: Page): Promise<Rendered[]> =>
  page.evaluate(() => (globalThis as unknown as { __cm: { renderedBytes(): Rendered[] } }).__cm.renderedBytes());

const currentBytes = async (page: Page): Promise<number> => {
  const current = (await rendered(page)).find((file) => file.active)!;
  return current.cacheBytes + current.rasterBytes;
};

/** The files that are not current and still keep something rendered. */
const holdingInactive = async (page: Page): Promise<string[]> =>
  (await rendered(page)).filter((file) => !file.active && file.cacheBytes + file.rasterBytes > 0).map((file) => file.name);

test('NFR-020 FIL-031 TST-021 forty real PDFs stay open in a small heap on a slow tablet, and a file that is left keeps nothing rendered', async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await forceFileInput(page);
  await throttleCpu(page, WEAK_TABLET.cpuSlowdown);
  await page.addInitScript((gb) => Object.defineProperty(globalThis.navigator, 'deviceMemory', { value: gb, configurable: true }), SMALLEST_BUCKET_GB);
  await page.goto(DEV_URL);
  const pdfs = realPdfs();
  expect(pdfs.length).toBeGreaterThan(0);
  const names = Array.from({ length: OPEN_FILES }, (_, i) => `file-${i}.pdf`);
  for (const [i, name] of names.entries()) {
    const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
    await page.getByRole('button', { name: label('openFile'), exact: true }).click();
    await (await chooser).setFiles({ name, mimeType: 'application/pdf', buffer: pdfs[i % pdfs.length]! });
    await expect(currentName(page)).toHaveText(name, { timeout: DOCUMENT_OPEN_TIMEOUT_MS });
    await waitForDrawnPage(page);
    // the current file has something rendered; every file left behind gives it all up
    await expect.poll(() => currentBytes(page), { timeout: DOCUMENT_OPEN_TIMEOUT_MS }).toBeGreaterThan(0);
    await expect.poll(() => holdingInactive(page), { timeout: DOCUMENT_OPEN_TIMEOUT_MS }).toEqual([]);
  }
  for (const name of [names[0]!, names[OPEN_FILES / 2]!, names[OPEN_FILES - 1]!]) {
    await switchTo(page, name);
    await waitForDrawnPage(page);
    await expect.poll(() => holdingInactive(page), { timeout: DOCUMENT_OPEN_TIMEOUT_MS }).toEqual([]);
  }
  expect((await rendered(page)).map((file) => file.name)).toEqual(names); // FIL-031: nothing was closed or evicted
  expect(errors).toEqual([]);
});
