import { expect, type Locator, type Page } from '@playwright/test';

/** A setting's dropdown (Material select) on the settings page. */
export const settingSelect = (page: Page, id: string): Locator => page.locator(`[data-setting="${id}"] mat-select`);

/** Opens the dropdown of a setting and picks the option with this value. */
export async function chooseSetting(page: Page, id: string, value: string): Promise<void> {
  await settingSelect(page, id).click();
  await page.locator(`mat-option[data-value="${value}"]`).click();
  await expect(page.locator('mat-option')).toHaveCount(0);
  await expect(settingSelect(page, id)).toHaveAttribute('data-value', value);
}
