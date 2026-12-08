import { expect, test } from '@playwright/test';

import { label } from './support/score';

/** Far below the seconds an icon stayed blank while a first visit's service worker held its request. */
const GLYPH_TIMEOUT_MS = 1_500;

test.use({ viewport: { width: 360, height: 640 } });

// The service worker is on (the default) and nothing waits for it: this is the first visit, while it installs.
test('UIX-010 icons of the sidenav opened right after the first load are drawn at once, without a request', { tag: '@smoke' }, async ({ page, context }) => {
  await page.goto('/');
  // UIX-068: the sidenav is what opens before a file is there
  const menu = page.getByRole('button', { name: label('mainMenu'), exact: true });
  await expect(menu).toBeVisible();
  const requests: string[] = [];
  // Requests of the page only. The sprite is part of the bundle, so nothing may ask for it.
  context.on('request', (request) => {
    if (request.url().includes('sprite.svg') && request.serviceWorker() === null) {
      requests.push(request.url());
    }
  });
  await menu.click();
  const glyphs = page.locator('mat-sidenav mat-icon svg path');
  await expect(glyphs.first()).toBeAttached();
  await expect
    .poll(() => glyphs.evaluateAll((paths) => paths.filter((path) => (path as SVGGraphicsElement).getBBox().width === 0).length), {
      timeout: GLYPH_TIMEOUT_MS,
    })
    .toBe(0);
  expect(requests).toEqual([]);
});
