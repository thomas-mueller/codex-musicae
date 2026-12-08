import { expect, test, type Page } from '@playwright/test';

import { expectSlide, label, openScoreInFullScreen, openScoreInOrganization, pastDeadTime, SCORE_PAGES } from './support/score';

test.use({ viewport: { width: 1280, height: 800 } });

const indicator = (page: Page) => page.locator('app-bottom-bar .indicator');
const shell = (page: Page) => page.locator('app-shell');

const NEXT_KEYS = ['PageDown', 'ArrowRight', 'ArrowDown', 'Space'];
const PREVIOUS_KEYS = ['PageUp', 'ArrowLeft', 'ArrowUp', 'Shift+Space'];

test('NAV-033 NAV-003 NAV-019 next and previous keys move one page, also with a drawing tool active', async ({ page }) => {
  await openScoreInOrganization(page);
  await page.getByRole('button', { name: label('pen'), exact: true }).click();
  for (const key of NEXT_KEYS) {
    await page.keyboard.press(key);
    await expect(indicator(page)).toHaveText(`2 / ${SCORE_PAGES}`);
    await page.keyboard.press(PREVIOUS_KEYS[NEXT_KEYS.indexOf(key)]!);
    await expect(indicator(page)).toHaveText(`1 / ${SCORE_PAGES}`);
  }
});

test('NAV-036 NAV-019 full screen mode: keys turn slides and Esc returns to the pages', async ({ page }) => {
  const n = await openScoreInFullScreen(page);
  await expect(page.locator('app-bottom-bar')).toBeHidden(); // UIX-009
  await page.keyboard.press('ArrowRight');
  await expectSlide(page, 2);
  await pastDeadTime(page);
  await page.keyboard.press('Shift+Space');
  await expectSlide(page, 1);
  await pastDeadTime(page);
  await page.keyboard.press('End');
  await expectSlide(page, n);
  await pastDeadTime(page);
  await page.keyboard.press('Home');
  await expectSlide(page, 1);
  await page.keyboard.press('Escape');
  await expect(shell(page)).toHaveAttribute('data-mode', 'organization');
});
