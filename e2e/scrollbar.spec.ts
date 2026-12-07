import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { leavePresentationWithEscape } from './support/fullscreen';
import { enterFullScreen, toggleSettings } from './support/modes';
import { label, openScoreInOrganization } from './support/score';

const WHEEL_PX = 300;

// Headless Chromium hides all scroll bars, which would hide the fault.
test.use({ viewport: { width: 1280, height: 800 }, launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName !== 'chromium' || testInfo.project.name !== 'chromium', 'classic scroll bars: desktop Chromium');
});

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });

/** Widths of the viewer's scroll bars, and whether the pages overflow it. */
const bars = (page: Page) =>
  page.getByTestId('org-viewer').evaluate((el: HTMLElement) => ({
    vertical: el.offsetWidth - el.clientWidth,
    horizontal: el.offsetHeight - el.clientHeight,
    overflowsX: el.scrollWidth > el.clientWidth,
    overflowsY: el.scrollHeight > el.clientHeight,
  }));

const expectNoBars = (page: Page) => expect.poll(async () => bars(page)).toMatchObject({ vertical: 0, horizontal: 0 });

const pageOverflows = (page: Page) =>
  page.locator('html').evaluate((el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth);

test('UIX-042 organization mode has no scroll bars, also zoomed, and the window never scrolls', async ({ page }) => {
  await openScoreInOrganization(page);
  await expectNoBars(page);
  const viewer = page.getByTestId('org-viewer');
  const top = () => viewer.evaluate((el) => el.scrollTop);
  const start = await top();
  await viewer.hover();
  await page.mouse.wheel(0, WHEEL_PX);
  await expect.poll(top).toBeGreaterThan(start);
  for (const width of [1280, 1279, 1001]) {
    await page.setViewportSize({ width, height: 800 });
    for (const fit of ['zoom-fit-page', 'zoom-fit-width']) {
      await button(page, 'zoomLevel').click();
      await page.getByTestId(fit).click();
      await expect.poll(async () => (await bars(page)).overflowsX).toBe(false);
      await expectNoBars(page);
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await button(page, 'zoomLevel').click();
  const percent = `${Math.max(...TUNABLES.zoom.percentages)}${TUNABLES.layout.percentSign}`;
  await page.getByTestId('zoom-menu').getByRole('menuitem', { name: percent, exact: true }).click();
  await expect.poll(async () => bars(page)).toMatchObject({ overflowsX: true, overflowsY: true });
  await expectNoBars(page);
  await button(page, 'zoomLevel').click();
  await page.getByTestId('zoom-fit-page').click();
  expect(await pageOverflows(page)).toBe(false);
  await enterFullScreen(page);
  await expect(page.getByTestId('slide-canvas')).toBeVisible();
  expect(await pageOverflows(page)).toBe(false);
  await leavePresentationWithEscape(page);
  await toggleSettings(page);
  await expect(page.locator('app-settings-view')).toBeVisible();
  expect(await pageOverflows(page)).toBe(false);
});
