import { expect, test } from '@playwright/test';

const viewports = [
  { width: 320, height: 568, sizeClass: 'compact' },
  { width: 800, height: 360, sizeClass: 'compact' },
  { width: 1280, height: 800, sizeClass: 'expanded' },
];

test('UIX-003 UIX-016 the size class follows the window, and no width scrolls horizontally', { tag: '@device' }, async ({ page }) => {
  await page.goto('/');
  for (const { width, height, sizeClass } of viewports) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('app-shell')).toHaveAttribute('data-size-class', sizeClass);
    expect(await page.locator('html').evaluate((e) => e.scrollWidth <= e.clientWidth), `${width}x${height}`).toBe(true);
  }
});
