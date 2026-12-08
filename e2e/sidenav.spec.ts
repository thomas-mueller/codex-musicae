import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { closeSidenav, openSidenav, sidenav } from './support/modes';

const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;

/** The backdrop takes clicks only once it shows, a moment after the sidenav does: before that they go to the app below. */
async function tapBackdrop(page: Page, x: number, y: number): Promise<void> {
  await expect(page.locator('.mat-drawer-backdrop')).toBeVisible();
  await page.mouse.click(x, y);
}

test.describe('larger window', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('UIX-068 starts closed, opens over the app over the full height and takes no width from it', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/');
    await expect(sidenav(page)).toBeHidden();
    await openSidenav(page);
    await expect.poll(async () => (await box(page, 'mat-sidenav')).width).toBe(TUNABLES.layout.sidenavWideWindowWidthPx);
    const panel = await box(page, 'mat-sidenav');
    expect([panel.y, panel.height]).toEqual([0, 800]);
    expect((await box(page, '[data-area="top"]')).width).toBe(1280);
    await closeSidenav(page);
    await openSidenav(page);
    await tapBackdrop(page, 100, 400);
    await expect(sidenav(page)).toBeHidden();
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
    await tapBackdrop(page, left / 2, 300);
    await expect(sidenav(page)).toBeHidden();
  });
});
