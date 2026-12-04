import { expect, test, type Locator, type Page } from '@playwright/test';

import { label, openScoreInOrganization, SCORE_BARS, SCORE_SYSTEMS } from './support/score';

/** ORG-055: without marks the playing order is the print order. */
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

test('@smoke ORG-026 ORG-027 ORG-029 ORG-055 the Display settings change what organization mode draws', async ({ page }) => {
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

  await changeDisplay(page, (display) => display.locator('[data-setting="pageNumbers"] select').selectOption('none'));
  await expect(page.getByTestId('system-label')).toHaveCount(0);
});

test('ORG-025 tapping a bar does nothing', async ({ page }) => {
  await openScoreInOrganization(page);
  // forced: a bar takes no pointer events, so the click lands on what is below it
  await page.getByTestId('org-bar').nth(1).click({ force: true });
  await expect(page.getByTestId('selection-chip')).toHaveCount(0);
  await expect(page.getByTestId('mark-zone')).toHaveCount(0);
});
