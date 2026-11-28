import { expect, test } from '@playwright/test';

import { openPdfBytes, pageCountOf, runProfile } from './support/corpus';
import { forceFileInput, SCORE_SYSTEMS_PER_PAGE, scoreBytes } from './support/score';
import { DETECTION_TIMEOUT_MS } from './support/timing';

// NFR-028, DEC-179: in WebKit pdf.js decodes without `ImageDecoder`, which lost the large scans of the standard score under CPU
// load. A test cannot load the machine reliably, so it checks the rule in the real browser and that the score is detected with it.
const DEV_URL = 'http://127.0.0.1:4174';

test.beforeEach(({ browserName }) => {
  test.skip(!['chromium', 'webkit'].includes(browserName), 'the rule is checked where it differs: WebKit against Chromium');
});

test('NFR-028 DET-035 only WebKit keeps pdf.js from using ImageDecoder, and detects the large scans of the standard score', async ({ page, browserName }) => {
  await forceFileInput(page);
  await page.goto(DEV_URL);
  const mayUse = await page.evaluate(() => (globalThis as unknown as { __cm: { pdfImageDecoder: () => boolean } }).__cm.pdfImageDecoder());
  expect(mayUse).toBe(browserName !== 'webkit');
  await openPdfBytes(page, 'score.pdf', scoreBytes);
  await pageCountOf(page);
  expect(await runProfile(page, 'v1-standard', false, DETECTION_TIMEOUT_MS)).toEqual(SCORE_SYSTEMS_PER_PAGE);
});
