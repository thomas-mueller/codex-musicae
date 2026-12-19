import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { SUMMARY_HEADER, SUMMARY_MARKER, summaryRow } from '../../scripts/lib/load-checks.mjs';
import { loadFiles, pickPerfPdfs, resolveCorpusEntry, type PerfPdf } from '../../scripts/lib/corpus-files.mjs';
import { TUNABLES } from '../../src/config/tunables';
import { detectionRunTimeoutMs, FILE_CHOOSER_TIMEOUT_MS } from '../support/timing';
import { enterFullScreen } from '../support/modes';
import { forceFileInput, label, SLIDE_COUNT } from '../support/score';

export const DEV_URL = 'http://127.0.0.1:4174';
const EXPECTED_PATH = 'e2e/corpus/expected.json';
const CI_FACTOR = process.env['CI'] ? TUNABLES.budgets.ciToleranceFactor : 1;
const P95 = 0.95;
const MEDIAN = 0.5;
const DECIMALS = 1;
const DARK_MAX = 128;
const RGBA = 4;
const PIXEL_POLL_MS = 100;
/** Detection of the regular real PDF with the most pages (one run, scaled by its page count). */
export const detectionTimeoutMs = (): number => detectionRunTimeoutMs(realPdfs().regular?.pages ?? 1);
export const PERF_WAIT_MS = 30_000;

/** A `T:budgets` number, widened by `T:budgets.ciToleranceFactor` on CI (TST-008). */
export function budget(key: 'slideChangeP95Ms' | 'drawingMaxLongTaskMs' | 'drawingMaxAddedLatencyMs' | 'maxJsHeapMb' | 'openToFirstSlideMs'): number {
  return TUNABLES.budgets[key] * CI_FACTOR;
}

export function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1))] ?? 0;
}

export const p95 = (values: readonly number[]): number => percentile(values, P95);

/** Prints the measurement and keeps it as a test annotation (each perf test reports what it measured). */
export function report(info: TestInfo, name: string, values: Record<string, number>, limit?: number): void {
  const text = Object.entries(values)
    .map(([k, v]) => `${k}=${v.toFixed(DECIMALS)}`)
    .join(' ');
  const line = `${name}: ${text}${limit === undefined ? '' : ` (limit ${limit.toFixed(DECIMALS)})`}`;
  process.stdout.write(`PERF ${line}\n`);
  info.annotations.push({ type: 'perf', description: line });
  appendSummaryRow(info, name, values, limit);
}

/** TST-026: one row per measured value in the job summary of the `perf` job (GitHub sets the file; nothing is uploaded). */
function appendSummaryRow(info: TestInfo, name: string, values: Record<string, number>, limit?: number): void {
  const file = process.env['GITHUB_STEP_SUMMARY'];
  if (!file) return;
  const entry = info.annotations.findLast((annotation) => annotation.type === 'entry')?.description;
  const present = existsSync(file) && readFileSync(file, 'utf8').includes(SUMMARY_MARKER);
  appendFileSync(file, `${present ? '' : SUMMARY_HEADER}${summaryRow({ entry, name, values, limit })}`);
}

export const summary = (values: readonly number[]): Record<string, number> => ({
  min: Math.min(...values),
  median: percentile(values, MEDIAN),
  p95: p95(values),
  max: Math.max(...values),
});

const NO_REAL_PDF_REASON = 'no real PDF in the corpus: put PDFs in e2e/corpus/real/ or URLs in e2e/corpus/urls.txt and run npm run corpus';

/** The PDFs of the `load` suite that exist on disk (V2-M3b S3: a `detection`-only entry is no perf file). */
export function loadPdfs(): PerfPdf[] {
  const entries = JSON.parse(readFileSync(EXPECTED_PATH, 'utf8')) as Parameters<typeof loadFiles>[0];
  const files: PerfPdf[] = [];
  for (const entry of loadFiles(entries)) {
    const { path } = resolveCorpusEntry({ entry, exists: existsSync });
    if (path !== null && entry.source !== undefined) files.push({ ...entry, path, bytes: statSync(path).size });
  }
  return files;
}

/** From the load files the ones the tests use (TST-015, see `pickPerfPdfs`). */
export function realPdfs(): { largest: PerfPdf | null; regular: PerfPdf | null; heavy: PerfPdf | null; scan: PerfPdf | null } {
  return pickPerfPdfs(loadPdfs());
}

/** Opens a load PDF through the file chooser. Returns the time when the file was handed over. */
export async function openLoadPdf(page: Page, url: string, pdf: PerfPdf): Promise<number> {
  const bytes = readFileSync(pdf.path);
  test.info().annotations.push({ type: 'entry', description: pdf.file });
  await forceFileInput(page);
  await page.goto(url);
  const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
  await page.getByRole('button', { name: label('openFile'), exact: true }).click();
  const chosen = await chooser;
  const started = Date.now();
  await chosen.setFiles({ name: pdf.file, mimeType: 'application/pdf', buffer: bytes });
  return started;
}

/** Opens a real corpus PDF: the largest one, the regular one with the most pages, the heavy (stress) one or the large scan. Returns the time when the file was handed over. */
export async function openReference(page: Page, url: string, kind: 'largest' | 'regular' | 'heavy' | 'scan'): Promise<number> {
  const pdf = realPdfs()[kind];
  if (pdf === null) {
    throw new Error(NO_REAL_PDF_REASON);
  }
  return openLoadPdf(page, url, pdf);
}

/** Enters full screen mode and waits until the slide shows paper and ink: visible canvas, nothing processing, at least one dark pixel. */
export async function waitForFirstSlideDrawn(page: Page): Promise<void> {
  await enterFullScreen(page);
  const canvas = page.getByTestId('slide-canvas');
  await expect(canvas).toBeVisible({ timeout: PERF_WAIT_MS });
  await expect(page.getByTestId('slide-empty-processing')).toHaveCount(0, { timeout: PERF_WAIT_MS });
  // Decided in the page: shipping the pixels of a whole slide to the test process on every poll would dominate the measurement.
  await expect
    .poll(
      () =>
        canvas.evaluate((element: HTMLCanvasElement, { dark, stride }: { dark: number; stride: number }) => {
          const context = element.getContext('2d');
          if (!context || element.width === 0 || element.height === 0) {
            return false;
          }
          const { data } = context.getImageData(0, 0, element.width, element.height);
          for (let i = 0; i < data.length; i += stride) {
            if (data[i]! < dark && data[i + 1]! < dark && data[i + 2]! < dark) {
              return true;
            }
          }
          return false;
        }, { dark: DARK_MAX, stride: RGBA }),
      { timeout: PERF_WAIT_MS, intervals: [PIXEL_POLL_MS] },
    )
    .toBe(true);
}

/** Detection is complete when the views name the number of slides. `pages` scales the wait (default: the regular PDF). */
export async function waitForDetectionComplete(page: Page, pages?: number): Promise<void> {
  await expect(page.locator(SLIDE_COUNT)).toHaveCount(1, { timeout: pages === undefined ? detectionTimeoutMs() : detectionRunTimeoutMs(pages) });
}

type Timings = { __frameMs?: number[]; __pending?: number | null };

/**
 * Collects, in the page, the time from every keydown (event time stamp) to the second animation frame after the shown
 * slide changed: the slide has been switched and a frame has been produced (NFR-001). Full screen mode; install before the presses.
 */
export async function installSlideChangeTimer(page: Page): Promise<void> {
  await page.evaluate(() => {
    const store = globalThis as unknown as Timings;
    store.__frameMs = [];
    store.__pending = null;
    globalThis.addEventListener(
      'keydown',
      (event) => {
        store.__pending = event.timeStamp;
      },
      true,
    );
    const view = globalThis.document.querySelector('app-presentation-view')!;
    new MutationObserver(() => {
      const started = store.__pending;
      if (started === null || started === undefined) {
        return;
      }
      store.__pending = null;
      requestAnimationFrame(() => requestAnimationFrame(() => store.__frameMs?.push(performance.now() - started)));
    }).observe(view, { attributes: true, attributeFilter: ['data-slide'] });
  });
}

export const recordedSlideChanges = (page: Page): Promise<number[]> => page.evaluate(() => [...((globalThis as unknown as Timings).__frameMs ?? [])]);

type Latencies = { __strokeMs?: number[] };

/** Collects, in the page, the time from every pointermove (event time stamp) to the next animation frame. */
export async function installStrokeLatencyTimer(page: Page): Promise<void> {
  await page.evaluate(() => {
    const store = globalThis as unknown as Latencies;
    store.__strokeMs = [];
    globalThis.addEventListener(
      'pointermove',
      (event) => {
        const started = event.timeStamp;
        requestAnimationFrame(() => store.__strokeMs?.push(performance.now() - started));
      },
      true,
    );
  });
}

export const takeStrokeLatencies = (page: Page): Promise<number[]> =>
  page.evaluate(() => {
    const store = globalThis as unknown as Latencies;
    const values = store.__strokeMs ?? [];
    store.__strokeMs = [];
    return values;
  });
