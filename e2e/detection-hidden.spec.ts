import { expect, test, type Page } from '@playwright/test';

import { expectDetectionDone, expectDetectionRunning } from './support/detection';
import { clickMode } from './support/modes';
import { forceFileInput, openScore, SCORE_BARS } from './support/score';
import { DETECTION_TIMEOUT_MS } from './support/timing';

type HiddenWindow = { __setHidden: (hidden: boolean) => void };

/**
 * A hidden tab as the app and pdf.js see it: `visibilityState` says hidden and, as in a browser, no animation frame runs until
 * the tab is shown again. Without the second part a display render would go on and the test would prove nothing.
 */
async function controlVisibility(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let hidden = false;
    const held: FrameRequestCallback[] = [];
    const requestFrame = globalThis.requestAnimationFrame.bind(globalThis);
    Object.defineProperty(globalThis.document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
    globalThis.requestAnimationFrame = (callback) => {
      if (!hidden) return requestFrame(callback);
      held.push(callback);
      return 0;
    };
    (globalThis as unknown as HiddenWindow).__setHidden = (value) => {
      hidden = value;
      if (!hidden) held.splice(0).forEach((callback) => requestFrame(callback));
      globalThis.document.dispatchEvent(new Event('visibilitychange'));
    };
  });
}

const setHidden = (page: Page, hidden: boolean) => page.evaluate((value) => (globalThis as unknown as HiddenWindow).__setHidden(value), hidden);

test.use({ viewport: { width: 1280, height: 800 } });
test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName !== 'chromium' || testInfo.project.name !== 'chromium', 'the hidden web tab is emulated on desktop Chromium');
});

test('DET-027 ORG-064 detection of a web tab that is hidden right after opening a file runs to the end', async ({ page }) => {
  await controlVisibility(page);
  await forceFileInput(page);
  await page.goto('/');
  await clickMode(page, 'modeOrganization'); // chosen before the file is opened; the viewer only shows once a document is ready
  await openScore(page);
  await setHidden(page, true);
  await expectDetectionRunning(page); // detection waits for the idle time after the click that opened the file
  await expectDetectionDone(page, DETECTION_TIMEOUT_MS);
  await setHidden(page, false);
  await expect(page.getByTestId('org-bar')).toHaveCount(SCORE_BARS);
});
