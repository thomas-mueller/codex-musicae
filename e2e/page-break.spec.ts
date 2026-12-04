import { expect, test, type Page } from '@playwright/test';

import { clickMode } from './support/modes';
import { label, openScoreInAnnotation, SCORE_SYSTEMS_PER_PAGE, slideCount } from './support/score';
import { SCROLL_TIMEOUT_MS } from './support/timing';

// No viewport of its own: runs with the one of each project, so also on the phone and tablet profiles.

async function choosePageBreak(page: Page, value: string): Promise<void> {
  await page.locator('app-top-bar').getByRole('button', { name: label('settings'), exact: true }).click();
  await page.locator('[data-setting="pageBreak"] select').selectOption(value);
  await clickMode(page, 'modeAnnotation');
  await expect(page.getByTestId('slide')).toBeVisible();
}

/** With the playing order of a score without marks: one slide per part of each page. */
const slidesWith = (perPage: number): number => SCORE_SYSTEMS_PER_PAGE.reduce((sum, systems) => sum + Math.min(perPage, systems), 0);

/** SLD-019: the ratio buttons are in the bar, or behind its More button on compact layouts. */
async function ratioButton(page: Page, key: string) {
  if ((await page.locator('app-shell').getAttribute('data-size-class')) === 'compact') {
    await page.locator('app-bottom-bar').getByRole('button', { name: label('overflow'), exact: true }).click();
    return page.locator('app-popup-host').getByRole('button', { name: label(key), exact: true });
  }
  return page.locator('app-bottom-bar').getByRole('button', { name: label(key), exact: true });
}

test('SLD-023 SLD-026 SLD-027 @smoke 1 to 4 slides per page cut every page and switch the ratio buttons off', async ({ page }) => {
  const off = await openScoreInAnnotation(page);
  for (const perPage of [1, 2, 3, 4]) {
    await choosePageBreak(page, String(perPage));
    await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBe(slidesWith(perPage));
  }
  await expect(await ratioButton(page, 'showMore')).toBeDisabled();
  await choosePageBreak(page, 'off');
  await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBe(off);
});

test('SLD-023 SLD-025 page break auto gives no slide fewer than off', async ({ page }) => {
  const off = await openScoreInAnnotation(page);
  await choosePageBreak(page, 'auto');
  await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBeGreaterThanOrEqual(off);
});
