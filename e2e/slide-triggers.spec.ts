import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { openScoreInOrganization } from './support/score';

test.use({ viewport: { width: 1280, height: 800 } });

/** Long enough for the first repetition and two more. */
const HOLD_MS = TUNABLES.layout.longPressMs + 2.5 * TUNABLES.gestures.holdRepeatIntervalMs;

const indicator = (page: Page) => page.locator('app-bottom-bar .indicator');
const current = async (page: Page): Promise<number> => Number((await indicator(page).textContent())!.split('/')[0]);

desktopTest('NAV-029 a held key repeats on the pages', async ({ page }) => {
  await openScoreInOrganization(page);
  await page.keyboard.down('PageDown');
  await page.waitForTimeout(HOLD_MS);
  await page.keyboard.up('PageDown');
  await expect.poll(() => current(page)).toBeGreaterThanOrEqual(4); // the press and at least two repetitions
  const afterKey = await current(page);
  await page.keyboard.down('PageUp');
  await page.waitForTimeout(HOLD_MS);
  await page.keyboard.up('PageUp');
  await expect.poll(() => current(page)).toBeLessThanOrEqual(afterKey - 2);
});
