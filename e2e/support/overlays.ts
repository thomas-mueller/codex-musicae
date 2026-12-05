import { expect, type Locator, type Page } from '@playwright/test';

import { label } from './score';
import { RETRY_TIMEOUT_MS } from './timing';

/** UIX-050: the bottom sheet of the compact layouts. */
export const sheet = (page: Page): Locator => page.getByTestId('sheet').first();

/** Opens the sheet of the floating button; with a tool active the first press only switches that off (UIX-051). */
export async function openTools(page: Page, fab: 'toolFab' | 'orgFab', nameOf: (key: string) => string = label): Promise<void> {
  const button = page.getByLabel(nameOf(fab), { exact: true });
  await expect(async () => {
    if (!(await sheet(page).isVisible())) {
      await button.click();
    }
    await expect(sheet(page)).toBeVisible({ timeout: RETRY_TIMEOUT_MS });
  }).toPass();
}
