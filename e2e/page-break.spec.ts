import { expect, test, type Page } from '@playwright/test';

import { clickMode, toggleSettings } from './support/modes';
import { chooseSetting } from './support/settings';
import { label, openScoreInAnnotation, SCORE_SYSTEMS_PER_PAGE, slideCount } from './support/score';
import { SCROLL_TIMEOUT_MS } from './support/timing';

// No viewport of its own: runs with the one of each project, so also on the phone and tablet profiles.

async function choosePageBreak(page: Page, value: string): Promise<void> {
  await toggleSettings(page);
  await chooseSetting(page, 'pageBreak', value);
  await clickMode(page, 'modeAnnotation');
  await expect(page.getByTestId('slide')).toBeVisible();
}

/** With the playing order of a score without marks: one slide per part of each page. */
const slidesWith = (perPage: number): number => SCORE_SYSTEMS_PER_PAGE.reduce((sum, systems) => sum + Math.min(perPage, systems), 0);

/** SLD-031: the ratio buttons are in the bar, or behind its More button on compact layouts. */
async function ratioButton(page: Page, key: string) {
  const bar = page.locator('app-bottom-bar');
  if ((await page.locator('app-shell').getAttribute('data-size-class')) !== 'compact') {
    return bar.getByRole('button', { name: label(key), exact: true });
  }
  await bar.getByRole('button', { name: label('aspectRatio'), exact: true }).click();
  return page.getByTestId('more-menu').getByRole('button', { name: label(key), exact: true });
}

test('SLD-023 SLD-025 SLD-026 SLD-027 @smoke the page breaks cut the pages and switch the ratio buttons off', async ({ page }) => {
  const off = await openScoreInAnnotation(page);
  for (const perPage of [1, 2, 3, 4]) {
    await choosePageBreak(page, String(perPage));
    await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBe(slidesWith(perPage));
  }
  await expect(await ratioButton(page, 'showMore')).toBeDisabled();
  // the compact layouts' popover stays open and would take the next click
  if ((await page.getByTestId('more-menu').count()) > 0) {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('more-menu')).toHaveCount(0);
  }
  await choosePageBreak(page, 'auto');
  await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBeGreaterThanOrEqual(off);
  await choosePageBreak(page, 'off');
  await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBe(off);
});
