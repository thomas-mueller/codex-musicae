import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { test, type Page } from '@playwright/test';

import { entriesOf, expectedFor, resolveCorpusEntry } from '../../scripts/lib/corpus-files.mjs';
import type { CorpusEntry } from '../../scripts/lib/corpus-schema.mjs';
import { openPdfBytes, pageCountOf, runProfile } from '../support/corpus';
import { forceFileInput } from '../support/score';
import { detectionRunTimeoutMs } from '../support/timing';

// Diagnosis tool of V2-M8 S5 (DEC-179), not a test of the app: it only runs when DIAG_OUT names a result file and DIAG_FILE a corpus
// file. Each run opens the file, detects it with the default parameters and appends one JSON line: the engine, the systems per page,
// the reviewed counts and what the raster probe saw. It asserts nothing, so repeated runs keep every result, also a failed one.
const DEV_URL = 'http://127.0.0.1:4174';
const CORPUS_DIR = 'e2e/corpus';
const BASE_TIMEOUT_MS = 120_000;
const WAIT_FACTOR = 2; // a loaded machine renders much slower than the ceiling of one run
const PROFILE = 'v1-standard';
const outputPath = process.env['DIAG_OUT'];
const fileName = process.env['DIAG_FILE'];

test.skip(!outputPath || !fileName, 'only run by hand with DIAG_OUT and DIAG_FILE set');

type Hook = { __cm: { systemCounts: () => { counts: (number | null)[] }; rasterFaults: () => unknown; detectionStats: () => unknown } };
const read = <T>(page: Page, key: 'systemCounts' | 'rasterFaults' | 'detectionStats'): Promise<T> =>
  page.evaluate((k) => (globalThis as unknown as Hook).__cm[k](), key) as Promise<T>;

test(`TST-013 DET-035 diagnose ${fileName}`, async ({ page }, testInfo) => {
  const all = JSON.parse(readFileSync(`${CORPUS_DIR}/expected.json`, 'utf8')) as CorpusEntry[];
  const entry = entriesOf(all, 'detection').find((candidate) => candidate.file === fileName);
  if (entry === undefined) throw new Error(`no detection entry ${fileName}`);
  const found = resolveCorpusEntry({ entry, exists: existsSync });
  test.skip(found.path === null, `file missing: ${found.reason}`);
  const engine = testInfo.project.name;
  const expected = expectedFor(entry, PROFILE, engine);
  const wait = WAIT_FACTOR * detectionRunTimeoutMs(expected.length);
  test.setTimeout(BASE_TIMEOUT_MS + wait);
  const started = Date.now();
  let counts: (number | null)[] | null;
  let error: string | null = null;
  // what pdf.js and the browser say while the file is opened and detected
  const messages: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning' || message.type() === 'error' || message.text().startsWith('Warning')) messages.push(`${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (e) => messages.push(`pageerror: ${e.message}`));
  page.on('worker', (worker) => worker.on('console', (message) => messages.push(`worker ${message.type()}: ${message.text()}`)));
  try {
    await forceFileInput(page);
    await page.goto(DEV_URL);
    await openPdfBytes(page, entry.file, readFileSync(found.path as string));
    await pageCountOf(page);
    counts = await runProfile(page, PROFILE, false, wait);
  } catch (e) {
    error = (e as Error).message.split('\n')[0] ?? 'error';
    counts = await read<{ counts: (number | null)[] }>(page, 'systemCounts').then((r) => r.counts).catch(() => null);
  }
  const faults = await read(page, 'rasterFaults').catch(() => null);
  const imageDecoder = await page.evaluate(() => (globalThis as unknown as { __cm: { pdfImageDecoder: () => boolean } }).__cm.pdfImageDecoder()).catch(() => null);
  // renders from the source beyond the working raster: with detection only, the pages rendered at their scan's resolution (DET-036;
  // pages detected from their scan's pixels, DET-037, render nothing)
  const directRenders = await page.evaluate(() => (globalThis as unknown as { __cm: { directRenders: () => number } }).__cm.directRenders()).catch(() => null);
  const stats = process.env['DIAG_STATS'] === '1' ? await read(page, 'detectionStats').catch(() => null) : null;
  // DIAG_RASTERS: also save what detection read, for the offline search: <dir>/<engine>/<file>/p<n>.png (1-based pages).
  const rasterDir = process.env['DIAG_RASTERS'];
  if (rasterDir && error === null) {
    const wanted = process.env['DIAG_PAGES']?.split(',').map(Number) ?? expected.map((_, i) => i + 1);
    const folder = `${rasterDir}/${engine}/${entry.file}`;
    mkdirSync(folder, { recursive: true });
    for (const number of wanted) {
      const url = await page.evaluate((i) => (globalThis as unknown as { __cm: { workingRaster: (i: number) => Promise<string> } }).__cm.workingRaster(i), number - 1);
      writeFileSync(`${folder}/p${number}.png`, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    }
    const sizes = await page.evaluate(() => (globalThis as unknown as { __cm: { pageSizes: () => unknown } }).__cm.pageSizes());
    writeFileSync(`${folder}/pages.json`, JSON.stringify(sizes));
  }
  const equal = JSON.stringify(counts) === JSON.stringify(expected);
  const line = { engine, imageDecoder, directRenders, file: entry.file, load: process.env['DIAG_LOAD'] === '1', repeat: testInfo.repeatEachIndex, equal, counts, expected, faults, seconds: (Date.now() - started) / 1000, error, stats, messages: [...new Set(messages)].slice(0, 40) };
  appendFileSync(outputPath as string, `${JSON.stringify(line)}\n`);
  for (const message of [...new Set(messages)].slice(0, 12)) console.log(`diagnose-message ${message.slice(0, 300)}`);
  console.log(`diagnose ${engine} directRenders=${directRenders} imageDecoder=${imageDecoder} load=${line.load} equal=${equal} ${JSON.stringify(counts)} faults=${JSON.stringify(faults)}${error ? ` error=${error}` : ''}`);
});
