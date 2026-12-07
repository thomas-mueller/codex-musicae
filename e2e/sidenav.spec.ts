import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { closeSidenav, openSidenav, sidenav } from './support/modes';

const WIDE = TUNABLES.layout.sidenavWideMinWidthPx;
const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;

test.describe('wide window', () => {
  test.use({ viewport: { width: WIDE, height: 800 } });

  test('UIX-068 open at start beside the app over the full height; closing gives the width back', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/');
    await expect(sidenav(page)).toBeVisible();
    const panel = await box(page, 'mat-sidenav');
    expect(panel.y).toBe(0);
    expect(panel.height).toBe(800);
    await expect.poll(async () => (await box(page, '[data-area="top"]')).width).toBeLessThanOrEqual(WIDE - panel.width + 1); // laid out after the panel shows
    await closeSidenav(page);
    await expect.poll(async () => (await box(page, '[data-area="top"]')).width).toBe(WIDE);
    await openSidenav(page);
  });
});

test.describe('medium window', () => {
  test.use({ viewport: { width: WIDE - 1, height: 800 } });

  test('UIX-068 starts closed and opens beside the app', async ({ page }) => {
    await page.goto('/');
    await expect(sidenav(page)).toBeHidden();
    await openSidenav(page);
    await expect(page.locator('.mat-drawer-backdrop.mat-drawer-shown')).toHaveCount(0);
  });
});

test.describe('minimum supported width', () => {
  test.use({ viewport: { width: TUNABLES.layout.minSupportedWidthPx, height: 568 } });

  test('UIX-068 UIX-016 starts closed, lies over the app and leaves a backdrop to tap', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/');
    await expect(sidenav(page)).toBeHidden();
    await openSidenav(page);
    const left = TUNABLES.layout.minSupportedWidthPx - (await box(page, 'mat-sidenav')).width;
    expect(left).toBeGreaterThanOrEqual(TUNABLES.layout.minTouchTargetPx - 1);
    await page.mouse.click(left / 2, 300);
    await expect(sidenav(page)).toBeHidden();
  });
});
