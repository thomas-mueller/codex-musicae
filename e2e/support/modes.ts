import { expect, type Locator, type Page } from '@playwright/test';

import { label } from './score';
import { RETRY_TIMEOUT_MS } from './timing';

export type ModeKey = 'modeOrganization' | 'modeAnnotation' | 'modePresentation';
export type PageKey = 'settings' | 'help';

/**
 * UIX-052: wide screens show the three mode buttons and the menu button with settings and help; narrow ones (the phone projects) one menu
 * button whose menu names all of them. Opens that menu when needed and returns the button or entry.
 */
async function reveal(page: Page, key: ModeKey | PageKey, nameOf: (key: string) => string): Promise<Locator> {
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

/** Chooses in the bar or in the menu, and waits for the menu to be gone: a closing menu must not serve the next choice. */
async function choose(page: Page, key: ModeKey | PageKey, nameOf: (key: string) => string): Promise<void> {
  await (await reveal(page, key, nameOf)).click();
  await expect(page.getByTestId('mode-menu')).toHaveCount(0);
}

export const clickMode = (page: Page, key: ModeKey, nameOf: (key: string) => string = label): Promise<void> => choose(page, key, nameOf);

/** UIX-025, UIX-062: opens a page and, used again, returns to the mode before. */
export const togglePage = (page: Page, key: PageKey, nameOf: (key: string) => string = label): Promise<void> => choose(page, key, nameOf);

/** UIX-025: opens the settings and, used again, returns to the mode before. */
export const toggleSettings = (page: Page, nameOf: (key: string) => string = label): Promise<void> => togglePage(page, 'settings', nameOf);
