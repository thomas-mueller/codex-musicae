import { expect, test, type Page } from '@playwright/test';

import { desktopTest } from './support/desktop';
import { isFullscreen, leavePresentationWithEscape, recordWakeLock, removeFullscreenAndWakeLock, wakeLog } from './support/fullscreen';
import { enterFullScreen } from './support/modes';
import { openScoreInOrganization } from './support/score';

test.use({ viewport: { width: 1280, height: 800 } });

const shell = (page: Page) => page.locator('app-shell');

desktopTest('PLT-005 the wake lock is acquired on entering presentation and released on leaving', async ({ page }) => {
  await recordWakeLock(page);
  await openScoreInOrganization(page);
  await enterFullScreen(page);
  await expect(shell(page)).toHaveAttribute('data-mode', 'presentation');
  await expect.poll(() => wakeLog(page)).toEqual(['acquire']);
  await leavePresentationWithEscape(page);
  await expect.poll(() => wakeLog(page)).toEqual(['acquire', 'release']);
});

desktopTest('PLT-004 PLT-005 without Fullscreen and Wake Lock APIs presentation mode still opens', async ({ page }) => {
  await removeFullscreenAndWakeLock(page);
  await openScoreInOrganization(page);
  await enterFullScreen(page);
  await expect(shell(page)).toHaveAttribute('data-mode', 'presentation');
  await leavePresentationWithEscape(page);
});

test('PLT-004 PLT-005 chromium: the button enters fullscreen; Esc and the center tap leave it', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Fullscreen API with a synthetic click: Chromium');
  await openScoreInOrganization(page);
  await enterFullScreen(page);
  await expect.poll(() => isFullscreen(page)).toBe(true);
  await leavePresentationWithEscape(page);
  await expect.poll(() => isFullscreen(page)).toBe(false);
  await enterFullScreen(page);
  await expect.poll(() => isFullscreen(page)).toBe(true);
  const box = (await page.locator('app-canvas-area .content').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(shell(page)).toHaveAttribute('data-mode', 'organization');
  await expect.poll(() => isFullscreen(page)).toBe(false);
});
