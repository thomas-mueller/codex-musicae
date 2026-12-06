import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { openScoreInAnnotation } from './support/score';

test.use({ viewport: { width: 1280, height: 800 } });

/** Long enough for the first repetition and two more. */
const HOLD_MS = TUNABLES.layout.longPressMs + 2.5 * TUNABLES.gestures.holdRepeatIntervalMs;

const indicator = (page: Page) => page.locator('app-bottom-bar .indicator');
const current = async (page: Page): Promise<number> => Number((await indicator(page).textContent())!.split('/')[0]);

desktopTest('NAV-029 a held key and a held tap zone repeat in annotation mode', async ({ page }) => {
  await openScoreInAnnotation(page);
  await page.keyboard.down('PageDown');
  await page.waitForTimeout(HOLD_MS);
  await page.keyboard.up('PageDown');
  const afterKey = await current(page);
  expect(afterKey).toBeGreaterThanOrEqual(4); // the press and at least two repetitions
  const box = (await page.locator('app-canvas-area .content').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(HOLD_MS);
  await page.mouse.up();
  expect(await current(page)).toBeLessThanOrEqual(afterKey - 2);
});
