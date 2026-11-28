import { expect, test, type Page } from '@playwright/test';

import { label, openScoreInOrganization, SCORE_BARS, SCORE_SYSTEMS, SCORE_SYSTEMS_PER_PAGE } from './support/score';

/** ORG-028: every page counts its own systems from 1, in the order of the pages. */
const NUMBERS = SCORE_SYSTEMS_PER_PAGE.flatMap((count) => Array.from({ length: count }, (_, i) => String(i + 1)));

const barTint = (page: Page) => page.getByTestId('org-bar').first().evaluate((bar) => getComputedStyle(bar, '::before').opacity);

/** Opens the settings, switches the given Display settings and returns to organization mode. */
async function switchDisplay(page: Page, ...ids: ('highlightSystems' | 'highlightBars' | 'numberSystems')[]): Promise<void> {
  await page.getByRole('button', { name: label('settings'), exact: true }).click();
  for (const id of ids) {
    await page.locator(`app-settings-view [data-group="display"] [data-setting="${id}"] input`).click();
  }
  await page.getByRole('button', { name: label('settings'), exact: true }).click();
  await expect(page.getByTestId('org-viewer')).toBeVisible();
}

test('@smoke ORG-026 ORG-027 ORG-028 ORG-029 the three Display settings change what organization mode draws', async ({ page }) => {
  await openScoreInOrganization(page);
  await expect(page.getByTestId('system-label')).toHaveText(NUMBERS);
  await expect(page.getByTestId('system-fill')).toHaveCount(0);
  await expect(page.getByTestId('org-bar')).toHaveCount(SCORE_BARS);
  expect(await barTint(page)).toBe('0');

  await switchDisplay(page, 'highlightSystems', 'highlightBars');
  await expect(page.getByTestId('system-fill')).toHaveCount(SCORE_SYSTEMS);
  await expect(page.getByTestId('system-label').first()).toHaveClass(/on-fill/);
  await expect.poll(() => barTint(page)).not.toBe('0');

  await switchDisplay(page, 'numberSystems');
  await expect(page.getByTestId('system-label')).toHaveCount(0);
});

test('ORG-027 with the bars not highlighted a bar can still be tapped, until V2-M10 replaces the chip', async ({ page }) => {
  await openScoreInOrganization(page);
  await page.getByTestId('org-bar').nth(1).click();
  await expect(page.getByTestId('selection-chip')).toBeVisible();
  expect(Number(await page.getByTestId('org-bar').nth(1).evaluate((bar) => getComputedStyle(bar, '::before').opacity))).toBeGreaterThan(0);
});
