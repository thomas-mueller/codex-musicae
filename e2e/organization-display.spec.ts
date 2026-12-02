import { expect, test, type Locator, type Page } from '@playwright/test';

import { label, openScoreInOrganization, SCORE_BARS, SCORE_SYSTEMS } from './support/score';

/** ORG-028: without marks the playing order is the print order. */
const NUMBERS = Array.from({ length: SCORE_SYSTEMS }, (_, i) => String(i + 1));

/** Opens the settings, changes a Display setting and returns to organization mode. */
async function changeDisplay(page: Page, change: (display: Locator) => Promise<unknown>): Promise<void> {
  await page.getByRole('button', { name: label('settings'), exact: true }).click();
  await change(page.locator('app-settings-view [data-group="display"]'));
  await page.getByRole('button', { name: label('settings'), exact: true }).click();
  await expect(page.getByTestId('org-viewer')).toBeVisible();
}

const highlight = (page: Page, value: 'none' | 'systems' | 'bars') =>
  changeDisplay(page, (display) => display.locator('[data-setting="highlight"] select').selectOption(value));

test('@smoke ORG-026 ORG-027 ORG-028 ORG-029 the Display settings change what organization mode draws', async ({ page }) => {
  await openScoreInOrganization(page);
  await expect(page.getByTestId('system-label')).toHaveText(NUMBERS);
  await expect(page.getByTestId('system-fill')).toHaveCount(0);
  await expect(page.getByTestId('org-bar')).toHaveCount(SCORE_BARS);
  await expect(page.getByTestId('org-bar-tint')).toHaveCount(0);
  const numberColor = () => page.getByTestId('system-label').first().evaluate((element) => getComputedStyle(element).color);
  const color = await numberColor();

  await highlight(page, 'systems');
  await expect(page.getByTestId('system-fill')).toHaveCount(SCORE_SYSTEMS);
  await expect(page.getByTestId('system-fill').first()).toHaveCSS('box-shadow', 'none');
  await expect(page.getByTestId('org-bar-tint')).toHaveCount(0);
  expect(await numberColor()).toBe(color);

  await highlight(page, 'bars');
  await expect(page.getByTestId('org-bar-tint')).toHaveCount(SCORE_BARS);
  await expect(page.getByTestId('system-fill')).toHaveCount(0);

  await changeDisplay(page, (display) => display.locator('[data-setting="numberSystems"] input').click());
  await expect(page.getByTestId('system-label')).toHaveCount(0);
});

/** The tint of the first bar's own hit area: invisible until the bar is selected. */
const barTint = (page: Page) => page.getByTestId('org-bar').first().evaluate((bar) => getComputedStyle(bar, '::before').opacity);

test('ORG-027 with the bars not highlighted a bar can still be tapped, until V2-M10 replaces the chip', async ({ page }) => {
  await openScoreInOrganization(page);
  expect(await barTint(page)).toBe('0');
  await page.getByTestId('org-bar').nth(1).click();
  await expect(page.getByTestId('selection-chip')).toBeVisible();
  expect(Number(await page.getByTestId('org-bar').nth(1).evaluate((bar) => getComputedStyle(bar, '::before').opacity))).toBeGreaterThan(0);
});
