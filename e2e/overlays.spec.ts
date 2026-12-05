import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { holdMouseUntil } from './support/long-press';
import { openTools } from './support/overlays';
import { label, openScoreInAnnotation } from './support/score';

// UIX-056: what a menu, a popover and a sheet leave to the rest of the app, on the projects with a mouse.

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });
const indicator = (page: Page) => page.locator('app-bottom-bar .indicator');

test.beforeEach(({ browserName }, testInfo) => {
  test.skip(testInfo.project.name !== browserName, 'mouse and keys: desktop projects');
});

test.describe('compact', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  const surfaces = [
    { name: 'the menu', open: (page: Page) => button(page, 'mainMenu').click(), part: (page: Page) => page.getByTestId('mode-menu') },
    { name: 'the popover', open: (page: Page) => button(page, 'aspectRatio').click(), part: (page: Page) => page.getByTestId('more-menu') },
    { name: 'the sheet', open: (page: Page) => openTools(page, 'toolFab'), part: (page: Page) => page.getByTestId('sheet') },
  ];

  for (const surface of surfaces) {
    test(`NAV-018 UIX-056 with ${surface.name} open the pedal keys still turn the page, and one Escape closes it`, async ({ page }) => {
      await openScoreInAnnotation(page);
      const first = await indicator(page).textContent();
      await surface.open(page);
      await expect(surface.part(page)).toBeVisible();
      await page.keyboard.press('PageDown');
      await expect(indicator(page)).not.toHaveText(first!);
      await expect(surface.part(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(surface.part(page)).toHaveCount(0);
    });
  }

  test('ANN-030 UIX-056 the drag that closes the sheet draws nothing', async ({ page }) => {
    await openScoreInAnnotation(page);
    await openTools(page, 'toolFab');
    const slide = (await page.getByTestId('slide-canvas').boundingBox())!;
    await page.mouse.move(slide.x + slide.width * 0.3, slide.y + slide.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(slide.x + slide.width * 0.6, slide.y + slide.height * 0.25, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByTestId('sheet')).toHaveCount(0);
    await openTools(page, 'toolFab');
    await expect(button(page, 'undo')).toHaveAttribute('aria-disabled', 'true');
  });

  test('UIX-056 UIX-022 a long press on a tool in the sheet opens its settings sheet at the bottom edge, over the bottom bar', async ({ page }) => {
    await openScoreInAnnotation(page);
    await openTools(page, 'toolFab');
    await holdMouseUntil(button(page, 'pen'), () => expect(page.locator('app-tool-popup')).toBeVisible());
    await expect(page.locator('app-tool-popup')).toBeVisible(); // the release chose nothing and closed nothing
    const box = (await page.locator('mat-bottom-sheet-container').boundingBox())!;
    expect(box.y + box.height).toBeGreaterThanOrEqual(740 - 1);
    expect(box.height).toBeGreaterThan(TUNABLES.layout.barHeightPx);
  });
});

test.describe('wide', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('UIX-056 FIL-008 the held open-file button opens the recent files, and the release chooses none', async ({ page }) => {
    await openScoreInAnnotation(page);
    await holdMouseUntil(button(page, 'openFile'), () => expect(page.getByTestId('recent-menu')).toBeVisible());
    await expect(page.getByTestId('recent-menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('recent-menu')).toHaveCount(0);
  });

  test('UIX-056 ANN-004 the tool settings stand beside their button and a press elsewhere closes them', async ({ page }) => {
    await openScoreInAnnotation(page);
    await holdMouseUntil(button(page, 'pen'), () => expect(page.getByTestId('tool-settings')).toBeVisible());
    const panel = (await page.getByTestId('tool-settings').boundingBox())!;
    const tool = (await button(page, 'pen').boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(tool.x + tool.width - 1);
    await page.mouse.click(1000, 400);
    await expect(page.getByTestId('tool-settings')).toHaveCount(0);
  });
});
