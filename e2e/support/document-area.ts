import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

import { closeSidenav, openSidenav, sidenav } from './modes';
import { label } from './score';

/**
 * SLD-032: does something with the controls of the Document area, the one that is open at start. A sidenav that was closed
 * is closed again, so that it covers nothing afterwards.
 */
export async function withDocumentArea(page: Page, act: (area: Locator) => Promise<void>): Promise<void> {
  await expect(page.getByRole('button', { name: label('mainMenu'), exact: true })).toBeVisible();
  const wasOpen = await sidenav(page).isVisible();
  await openSidenav(page);
  await act(page.locator('app-document-view'));
  if (!wasOpen) {
    await closeSidenav(page);
  }
}

export const ratioButton = (area: Locator, key: 'showMore' | 'showLess' | 'ratioReset'): Locator =>
  area.getByRole('button', { name: label(key), exact: true });

export async function pressRatio(page: Page, key: 'showMore' | 'showLess' | 'ratioReset', times = 1): Promise<void> {
  await withDocumentArea(page, async (area) => {
    for (let i = 0; i < times; i++) {
      await ratioButton(area, key).click();
    }
  });
}

/** ORG-060: checks "Number systems" of the Document area, which is off at the start. */
export async function showSystemNumbers(page: Page): Promise<void> {
  await withDocumentArea(page, async (area) => {
    const box = area.getByTestId('numberSystems').getByRole('checkbox');
    if (!(await box.isChecked())) {
      await box.click();
    }
  });
}
