import { expect, type Locator, type Page } from '@playwright/test';

import { label } from './score';
import { RETRY_TIMEOUT_MS } from './timing';

export type ModeKey = 'modeOrganization' | 'modeAnnotation' | 'modePresentation';
export type PageKey = 'settings' | 'help';

/**
 * UIX-077: wide screens show the three mode buttons; narrow ones (the phone projects) one menu button whose menu names them.
 * Opens that menu when needed and returns the button or entry.
 */
export async function revealMode(page: Page, key: ModeKey, nameOf: (key: string) => string = label): Promise<Locator> {
  const direct = page.getByRole('button', { name: nameOf(key), exact: true });
  const entry = page.getByTestId('mode-menu').getByRole('menuitem', { name: nameOf(key), exact: true });
  const collapsed = page.getByRole('button', { name: nameOf('mainMenu'), exact: true });
  await expect(direct.or(collapsed).or(entry).first()).toBeVisible();
  // The tap can land before the app reacts (WebKit): repeat it until the choice shows.
  await expect(async () => {
    if (!(await direct.or(entry).first().isVisible())) {
      await collapsed.click();
    }
    await expect(direct.or(entry).first()).toBeVisible({ timeout: RETRY_TIMEOUT_MS });
  }).toPass();
  return direct.or(entry).first();
}

/** Chooses in the bar or in the menu, and waits for the menu to be gone: a closing menu must not serve the next choice. */
export async function clickMode(page: Page, key: ModeKey, nameOf: (key: string) => string = label): Promise<void> {
  await (await revealMode(page, key, nameOf)).click();
  await expect(page.getByTestId('mode-menu')).toHaveCount(0);
}

export const sidenav = (page: Page): Locator => page.locator('mat-sidenav');

/** UIX-068: opens the sidenav if it is closed: by the button, on a narrow top bar through its menu. */
export async function openSidenav(page: Page, nameOf: (key: string) => string = label): Promise<void> {
  const trigger = page.getByRole('button', { name: nameOf('mainMenu'), exact: true });
  const entry = page.getByTestId('mode-menu').getByRole('menuitem', { name: nameOf('sidenav'), exact: true });
  await expect(trigger).toBeVisible();
  await expect(async () => {
    if (!(await sidenav(page).isVisible())) {
      if (!(await entry.isVisible())) {
        await trigger.click();
      }
      await expect(entry.or(sidenav(page)).first()).toBeVisible({ timeout: RETRY_TIMEOUT_MS });
      if (await entry.isVisible()) {
        await entry.click();
      }
    }
    await expect(sidenav(page)).toBeVisible({ timeout: RETRY_TIMEOUT_MS });
  }).toPass();
  await expect(page.getByTestId('mode-menu')).toHaveCount(0);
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
