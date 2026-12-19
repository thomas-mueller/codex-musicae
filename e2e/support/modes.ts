import { expect, type Locator, type Page } from '@playwright/test';

import { label } from './score';
import { RETRY_TIMEOUT_MS } from './timing';

export type PageKey = 'document' | 'settings' | 'help' | 'info';

/** UIX-067, UIX-070: enters full screen mode with the floating button over the pages. */
export async function enterFullScreen(page: Page, nameOf: (key: string) => string = label): Promise<void> {
  const shell = page.locator('app-shell');
  // The tap can land before the app reacts (WebKit): repeat it until the mode shows.
  await expect(async () => {
    if ((await shell.getAttribute('data-mode')) !== 'presentation') {
      await page.getByRole('button', { name: nameOf('fullScreen'), exact: true }).click();
    }
    await expect(shell).toHaveAttribute('data-mode', 'presentation', { timeout: RETRY_TIMEOUT_MS });
  }).toPass();
}

export const sidenav = (page: Page): Locator => page.locator('mat-sidenav');

/** UIX-068: opens the sidenav if it is closed. */
export async function openSidenav(page: Page, nameOf: (key: string) => string = label): Promise<void> {
  const trigger = page.getByRole('button', { name: nameOf('mainMenu'), exact: true });
  await expect(trigger).toBeVisible();
  await expect(async () => {
    if (!(await sidenav(page).isVisible())) {
      await trigger.click();
    }
    await expect(sidenav(page)).toBeVisible({ timeout: RETRY_TIMEOUT_MS });
  }).toPass();
}

export async function closeSidenav(page: Page, nameOf: (key: string) => string = label): Promise<void> {
  await page.getByRole('button', { name: nameOf('closeSidenav'), exact: true }).click();
  await expect(sidenav(page)).toBeHidden();
}

/** UIX-068: shows an area of the sidenav; used again while it shows, closes the sidenav. */
export async function toggleArea(page: Page, key: PageKey, nameOf: (key: string) => string = label): Promise<void> {
  const area = page.locator(`[data-side-area="${key}"]`);
  await expect(page.getByRole('button', { name: nameOf('mainMenu'), exact: true })).toBeVisible();
  const expanded = async (): Promise<boolean> => /mat-expanded/.test((await area.getAttribute('class')) ?? '');
  if ((await sidenav(page).isVisible()) && (await expanded())) {
    await closeSidenav(page, nameOf);
    return;
  }
  await openSidenav(page, nameOf);
  if (!(await expanded())) {
    await area.locator('mat-expansion-panel-header').first().click();
  }
  await expect(area).toHaveClass(/mat-expanded/);
  await expect(area.locator(`app-${key}-view`)).toBeVisible(); // loaded when first opened
}

export const toggleSettings = (page: Page, nameOf: (key: string) => string = label): Promise<void> => toggleArea(page, 'settings', nameOf);
