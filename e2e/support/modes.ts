import { expect, type Locator, type Page } from '@playwright/test';

import { label } from './score';
import { RETRY_TIMEOUT_MS } from './timing';

export type ModeKey = 'modeOrganization' | 'modeAnnotation' | 'modePresentation';

/**
 * UIX-052: wide screens show the three mode buttons and the settings button; narrow ones (the phone projects) one menu
 * button whose menu names all four. Opens that menu when needed and returns the button or entry.
 */
async function reveal(page: Page, key: ModeKey | 'settings', nameOf: (key: string) => string): Promise<Locator> {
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

export const revealMode = (page: Page, key: ModeKey, nameOf: (key: string) => string = label): Promise<Locator> => reveal(page, key, nameOf);

export async function clickMode(page: Page, key: ModeKey, nameOf: (key: string) => string = label): Promise<void> {
  await (await reveal(page, key, nameOf)).click();
}

/** UIX-025: opens the settings and, used again, returns to the mode before. */
export async function toggleSettings(page: Page, nameOf: (key: string) => string = label): Promise<void> {
  await (await reveal(page, 'settings', nameOf)).click();
}
