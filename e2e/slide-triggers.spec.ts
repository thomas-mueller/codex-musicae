import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { leavePresentationWithEscape } from './support/fullscreen';
import { clickMode } from './support/modes';
import { enterOrganization, forceFileInput, label, openScore, openScoreInAnnotation, SCORE_PAGES } from './support/score';

test.use({ viewport: { width: 1280, height: 800 } });

/** Long enough for the first repetition and two more. */
const HOLD_MS = TUNABLES.layout.longPressMs + 2.5 * TUNABLES.gestures.holdRepeatIntervalMs;
const DEAD_MS = TUNABLES.navigation.deadTime.defaultSec * 1000;

const indicator = (page: Page) => page.locator('app-bottom-bar .indicator');
const current = async (page: Page): Promise<number> => Number((await indicator(page).textContent())!.split('/')[0]);

desktopTest('NAV-025 in slide mode a second press right after a slide change is dropped', async ({ page }) => {
  await openScoreInAnnotation(page);
  await clickMode(page, 'modePresentation');
  await expect(page.locator('app-shell')).toHaveAttribute('data-mode', 'presentation');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(DEAD_MS * 2); // nothing was queued
  await leavePresentationWithEscape(page);
  await expect(indicator(page)).toHaveText(/^2 \/ \d+$/);
});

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

desktopTest('NAV-029 UIX-049 a held next button repeats in organization mode', async ({ page }) => {
  await forceFileInput(page);
  await page.goto('/');
  await openScore(page);
  await enterOrganization(page);
  await expect(indicator(page)).toHaveText(`1 / ${SCORE_PAGES}`);
  const next = page.getByRole('button', { name: label('next'), exact: true });
  const box = (await next.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(HOLD_MS);
  await page.mouse.up();
  await expect.poll(() => current(page)).toBeGreaterThanOrEqual(3);
});
