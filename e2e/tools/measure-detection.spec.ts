import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { test, type Page } from '@playwright/test';

import { entriesOf, expectedFor, resolveCorpusEntry } from '../../scripts/lib/corpus-files.mjs';
import type { CorpusEntry } from '../../scripts/lib/corpus-schema.mjs';
import { openPdfBytes, pageCountOf, runProfile } from '../support/corpus';
import { forceFileInput } from '../support/score';
import { detectionRunTimeoutMs } from '../support/timing';

// Measuring tool of V2-M8 S1 (DEC-174), not a test of the app: it only runs when DETECTION_MEASURE_OUT names a result file. Per PDF it
// records the systems per page under `v1-standard` (and whether they equal the reviewed counts), the size range of the systems and the
// number of connected components per page, which size the new default limits and the caps of the kept component boxes (DET-034).
const DEV_URL = 'http://127.0.0.1:4174';
const CORPUS_DIR = 'e2e/corpus';
const BASE_TIMEOUT_MS = 120_000;
const PROFILE = 'v1-standard';
const outputPath = process.env['DETECTION_MEASURE_OUT'];
/** V2-M8 S3 (DEC-177): with this set the page says it is hidden, so every page is rendered as in a hidden tab (print intent). */
const asHidden = process.env['DETECTION_MEASURE_HIDDEN'] === '1';

// Not part of the test runs: listed and run only with TOOLS=1 (playwright.config.ts).
test.skip(!outputPath, 'only run by hand with DETECTION_MEASURE_OUT set');
test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName !== 'chromium' || testInfo.project.name !== 'chromium', 'the debug hook is used on desktop Chromium with the development build');
});

/** A failed test restarts the worker: merge into the file instead of keeping the results in memory. */
function record(file: string, value: unknown): void {
  const done = existsSync(outputPath as string) ? (JSON.parse(readFileSync(outputPath as string, 'utf8')) as Record<string, unknown>) : {};
  writeFileSync(outputPath as string, JSON.stringify({ ...done, [file]: value }));
}

const statsOf = (page: Page): Promise<unknown> =>
  page.evaluate(() => (globalThis as unknown as { __cm: { detectionStats: () => unknown } }).__cm.detectionStats());

const all = JSON.parse(readFileSync(`${CORPUS_DIR}/expected.json`, 'utf8')) as CorpusEntry[];
const detection = entriesOf(all, 'detection').filter((entry) => entry.reviewed !== false);
// A load-only file has no reviewed counts: it is measured for its page count, which the share of the document limit depends on.
const loadOnly = entriesOf(all, 'load').filter((entry) => !detection.some((d) => d.file === entry.file));

for (const entry of [...detection, ...loadOnly]) {
  test(`TST-013 DET-032 DET-034 measure ${entry.file}`, async ({ page }) => {
    const found = resolveCorpusEntry({ entry, exists: existsSync });
    test.skip(found.path === null, `file missing: ${found.reason}`);
    await forceFileInput(page);
    if (asHidden) {
      await page.addInitScript(() => Object.defineProperty(globalThis.document, 'visibilityState', { configurable: true, get: () => 'hidden' }));
    }
    await page.goto(DEV_URL);
    await openPdfBytes(page, entry.file, readFileSync(found.path as string));
    const pages = await pageCountOf(page);
    const wait = detectionRunTimeoutMs(pages);
    test.setTimeout(BASE_TIMEOUT_MS + wait);
    const started = Date.now();
    // A new document is detected with the default parameters, which are PROFILE.
    const counts = await runProfile(page, PROFILE, false, wait);
    const standardMs = Date.now() - started;
    const expected = detection.includes(entry) ? expectedFor(entry, PROFILE, 'chromium') : null;
    const equal = expected === null ? null : JSON.stringify(counts) === JSON.stringify(expected);
    record(entry.file, { asHidden, pages, counts, expected, equal, standardMs, standard: await statsOf(page) });
    console.log(`measure ${entry.file} pages=${pages} equal=${equal} standard=${standardMs}ms`);
  });
}
