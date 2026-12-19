import { test } from '@playwright/test';

import { openPdfBytes } from '../support/corpus';
import { corpusCases, runCorpusCase } from '../support/corpus-case';
import { forceFileInput } from '../support/score';

// The detection suite (V2-M3b S2, TST-024): every reviewed `detection` entry of expected.json is detected once per profile and must give the owner's
// counts, or the numbers of the deviation that matches the profile and the engine. Since V2-M18 it is its own Playwright project (`detection`: desktop
// Chromium, development build with the debug hook); the same entries run on an Android tablet emulator (native/detection, engine `android`). Firefox
// and WebKit no longer run the corpus: detection is one OpenCV pipeline for every browser (DEC-182). NFR-025, DET-013, DET-035.
const DEV_URL = 'http://127.0.0.1:4174';

for (const corpusCase of corpusCases()) {
  test(`TST-002 TST-015 DET-013 DET-035 NFR-025 TST-024 corpus ${corpusCase.entry.file} (${corpusCase.profile})`, async ({ page }) => {
    await runCorpusCase(page, corpusCase, {
      engine: 'chromium',
      open: async (target, file, bytes) => {
        await forceFileInput(target);
        await target.goto(DEV_URL);
        await openPdfBytes(target, file, bytes);
      },
    });
  });
}
