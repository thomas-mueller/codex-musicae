import { existsSync, readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

import { enginesOf, entriesOf, expectedFor, profilesOf, resolveCorpusEntry } from '../../scripts/lib/corpus-files.mjs';
import type { CorpusEntry } from '../../scripts/lib/corpus-schema.mjs';

import { openPdfBytes, pageCountOf, runProfile } from '../support/corpus';
import { detectionRunTimeoutMs } from '../support/timing';
import { forceFileInput } from '../support/score';

// The detection suite (V2-M3b S2, TST-024): every reviewed `detection` entry of expected.json is detected once per profile and must give the owner's
// counts, or the numbers of the deviation that matches the profile and the engine. Since V2-M18 it is its own Playwright project (`detection`: desktop
// Chromium, development build with the debug hook); the same entries run on an Android tablet emulator (native/, engine `android`). Firefox and WebKit
// no longer run the corpus: detection is one OpenCV pipeline for every browser (DEC-182). NFR-025, DET-013, DET-035.
const DEV_URL = 'http://127.0.0.1:4174';
const CORPUS_DIR = 'e2e/corpus';
/** The engine this project runs; the key of `engines` and of a deviation in expected.json. */
const ENGINE = 'chromium';
const TEST_BASE_TIMEOUT_MS = 120_000; // opening and start-up; the detection runs come on top, scaled by the page count (TST-027)
/** A new document is detected with the default parameters, which are this profile; any other profile run follows it. */
const INITIAL_PROFILE = 'v1-standard';
const MESSAGES_SHOWN = 12;

const entries = entriesOf(JSON.parse(readFileSync(`${CORPUS_DIR}/expected.json`, 'utf8')) as CorpusEntry[], 'detection');
const profiles = JSON.parse(readFileSync(`${CORPUS_DIR}/profiles.json`, 'utf8')) as Record<string, { default?: boolean }>;

for (const entry of entries) {
  for (const profile of profilesOf(entry, profiles)) {
    test(`TST-002 TST-015 DET-013 DET-035 NFR-025 TST-024 corpus ${entry.file} (${profile})`, async ({ page }) => {
      const engine = ENGINE;
      test.skip(!enginesOf(entry).includes(engine), `${entry.file} is not asserted on ${engine}: ${entry.note}`);
      test.skip(entry.reviewed === false, `${entry.file} is not reviewed yet: check its entry in expected.json and set "reviewed": true`);
      const found = resolveCorpusEntry({ entry, exists: existsSync });
      test.skip(found.path === null, `file missing: ${found.reason}`);
      const expected = expectedFor(entry, profile, engine);
      // TST-027: the time of the test is the opening plus the initial run and one run of the profile, each scaled by the page count.
      const wait = detectionRunTimeoutMs(expected.length);
      test.setTimeout(TEST_BASE_TIMEOUT_MS + 2 * wait);
      // what pdf.js and the browser say meanwhile, printed with wrong counts: the CI job log is all there is of a run there
      const messages: string[] = [];
      const note = (type: string, text: string): void => {
        if (type === 'warning' || type === 'error' || text.startsWith('Warning')) messages.push(`${type}: ${text}`);
      };
      page.on('console', (message) => note(message.type(), message.text()));
      page.on('pageerror', (error) => messages.push(`pageerror: ${error.message}`));
      page.on('worker', (worker) => worker.on('console', (message) => note(message.type(), message.text())));
      await forceFileInput(page);
      await page.goto(DEV_URL);
      await openPdfBytes(page, entry.file, readFileSync(found.path as string));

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
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`corpus ${engine} ${entry.file} ${profile} ${seconds}s ${JSON.stringify(counts)} expected=${JSON.stringify(expected)}`);
      test.info().annotations.push({ type: 'systems per page', description: JSON.stringify(counts) });
      if (JSON.stringify(counts) !== JSON.stringify(expected)) {
        // NFR-028: `flat` counts working rasters of a single colour, which tells a page rendered blank from a wrong detection
        const faults = await page.evaluate(() => (globalThis as unknown as { __cm: { rasterFaults: () => unknown } }).__cm.rasterFaults());
        console.log(`corpus-fault ${engine} ${entry.file} rasters=${JSON.stringify(faults)} messages=${JSON.stringify([...new Set(messages)].slice(0, MESSAGES_SHOWN))}`);
      }

      expect(counts, `${engine} ${entry.file} ${profile}: ${entry.note}`).toEqual(expected);
    });
  }
}
