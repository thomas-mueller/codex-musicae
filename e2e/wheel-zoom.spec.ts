import { expect, test, type Page } from '@playwright/test';

import { desktopTest } from './support/desktop';
import { expectSlide, label, openScoreInFullScreen, openScoreInOrganization } from './support/score';

const NOTCH = 100;

test.use({ viewport: { width: 1280, height: 800 } });

const zoomText = (page: Page) => page.getByRole('button', { name: label('zoomLevel'), exact: true });
const zoomOf = async (page: Page): Promise<number> => Number.parseInt((await zoomText(page).textContent())!, 10);

desktopTest('NAV-011 a wheel notch turns a slide in full screen mode', async ({ page }) => {
  await openScoreInFullScreen(page);
  const box = (await page.locator('app-canvas-area .content').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, NOTCH);
  await expectSlide(page, 2);
});

desktopTest('NAV-013 NAV-033 Ctrl+wheel and Ctrl keys zoom the pages', async ({ page }) => {
  await openScoreInOrganization(page);
  const fit = await zoomOf(page);
  const box = (await page.locator('app-canvas-area .content').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -NOTCH);
  await page.keyboard.up('Control');
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(fit);
  await page.keyboard.press('Control+Digit0');
  await expect.poll(() => zoomOf(page)).toBe(fit);
  await page.keyboard.press('Control+Equal');
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(fit);
  await page.keyboard.press('Control+Minus');
  await expect.poll(() => zoomOf(page)).toBe(fit);
});
