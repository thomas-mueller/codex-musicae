import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

import { enginesOf, entriesOf, expectedFor, profilesOf, resolveCorpusEntry } from '../../scripts/lib/corpus-files.mjs';
import type { CorpusEntry } from '../../scripts/lib/corpus-schema.mjs';

import { pageCountOf, runProfile } from './corpus';
import { detectionRunTimeoutMs } from './timing';

// One detection case of the corpus: a reviewed `detection` entry of expected.json under one profile (TST-024). The detection suite on desktop Chromium
// (e2e/detection) and the one on the Android emulator (native/detection) both run the cases through `runCorpusCase`; only how the PDF is opened differs.

const CORPUS_DIR = 'e2e/corpus';
const TEST_BASE_TIMEOUT_MS = 120_000; // opening and start-up; the detection runs come on top, scaled by the page count (TST-027)
/** A new document is detected with the default parameters, which are this profile; any other profile run follows it. */
const INITIAL_PROFILE = 'v1-standard';
const MESSAGES_SHOWN = 12;
const MS_PER_SECOND = 1000;

export interface CorpusCase {
  readonly entry: CorpusEntry;
  readonly profile: string;
}

/** Every reviewed or not `detection` entry with each profile it runs under. */
export function corpusCases(): CorpusCase[] {
  const entries = entriesOf(JSON.parse(readFileSync(`${CORPUS_DIR}/expected.json`, 'utf8')) as CorpusEntry[], 'detection');
  const profiles = JSON.parse(readFileSync(`${CORPUS_DIR}/profiles.json`, 'utf8')) as Record<string, { default?: boolean }>;
  return entries.flatMap((entry) => profilesOf(entry, profiles).map((profile) => ({ entry, profile })));
}

export interface CorpusRun {
  /** The key of `engines` and of a deviation in expected.json: `chromium` or `android`. */
  readonly engine: string;
  /** Opens the PDF in the page and returns when the app has taken it over. */
  readonly open: (page: Page, file: string, bytes: Buffer) => Promise<void>;
  /** How much slower than desktop Chromium the environment is: the waits and the test time are multiplied by it. */
  readonly slowdown?: number;
}

/** Opens the PDF of a case, waits for the detection with the profile and compares the systems per page with the reviewed counts. */
export async function runCorpusCase(page: Page, { entry, profile }: CorpusCase, run: CorpusRun): Promise<void> {
  const { engine } = run;
  test.skip(!enginesOf(entry).includes(engine), `${entry.file} is not asserted on ${engine}: ${entry.note}`);
  test.skip(entry.reviewed === false, `${entry.file} is not reviewed yet: check its entry in expected.json and set "reviewed": true`);
  const found = resolveCorpusEntry({ entry, exists: existsSync });
  test.skip(found.path === null, `file missing: ${found.reason}`);
  const expected = expectedFor(entry, profile, engine);
  // TST-027: the time of the test is the opening plus the initial run and one run of the profile, each scaled by the page count.
  const wait = detectionRunTimeoutMs(expected.length) * (run.slowdown ?? 1);
  test.setTimeout(TEST_BASE_TIMEOUT_MS * (run.slowdown ?? 1) + 2 * wait);
  // what pdf.js and the browser say meanwhile, printed with wrong counts: the CI job log is all there is of a run there
  const messages: string[] = [];
  const note = (type: string, text: string): void => {
    if (type === 'warning' || type === 'error' || text.startsWith('Warning')) messages.push(`${type}: ${text}`);
  };
  page.on('console', (message) => note(message.type(), message.text()));
  page.on('pageerror', (error) => messages.push(`pageerror: ${error.message}`));
  page.on('worker', (worker) => worker.on('console', (message) => note(message.type(), message.text())));
  await run.open(page, entry.file, readFileSync(found.path as string));

  const started = Date.now();
  let counts: (number | null)[];
  try {
    // A re-run request before the document is open is dropped: wait for the initial run, then ask for the profile.
    await pageCountOf(page);
    await runProfile(page, INITIAL_PROFILE, false, wait);
    counts = profile === INITIAL_PROFILE ? await runProfile(page, profile, false, wait) : await runProfile(page, profile, true, wait);
  } catch (error) {
    throw new Error(`detection did not finish on ${engine} for ${entry.file} (${profile}): ${(error as Error).message}`, { cause: error });
  }
  const seconds = ((Date.now() - started) / MS_PER_SECOND).toFixed(1);
  // the log line the CI job log is read from (no console in support code: lint)
  process.stdout.write(`corpus ${engine} ${entry.file} ${profile} ${seconds}s ${JSON.stringify(counts)} expected=${JSON.stringify(expected)}\n`);
  test.info().annotations.push({ type: 'systems per page', description: JSON.stringify(counts) });
  if (JSON.stringify(counts) !== JSON.stringify(expected)) {
    // NFR-028: `flat` counts working rasters of a single colour, which tells a page rendered blank from a wrong detection
    const faults = await page.evaluate(() => (globalThis as unknown as { __cm: { rasterFaults: () => unknown } }).__cm.rasterFaults());
    process.stdout.write(`corpus-fault ${engine} ${entry.file} rasters=${JSON.stringify(faults)} messages=${JSON.stringify([...new Set(messages)].slice(0, MESSAGES_SHOWN))}\n`);
  }

  expect(counts, `${engine} ${entry.file} ${profile}: ${entry.note}`).toEqual(expected);
}
