import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { label, openScoreInOrganization } from './support/score';

const ROUNDING_PX = 1;
const WHEEL_PX = 300;

// Headless Chromium hides all scroll bars, which would hide the fault.
test.use({ viewport: { width: 1280, height: 800 }, launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName !== 'chromium' || testInfo.project.name !== 'chromium', 'classic scroll bars: desktop Chromium');
});

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });

/** Widths of the viewer's scroll bars, and how far the viewer reaches beyond the window. */
const bars = (page: Page) =>
  page.getByTestId('org-viewer').evaluate((el: HTMLElement) => ({
    vertical: el.offsetWidth - el.clientWidth,
    horizontal: el.offsetHeight - el.clientHeight,
    beyond: el.getBoundingClientRect().right - el.parentElement!.getBoundingClientRect().right,
    overflowsX: el.scrollWidth > el.clientWidth,
    overflowsY: el.scrollHeight > el.clientHeight,
  }));

async function expectVerticalBarOutside(page: Page): Promise<void> {
  await expect(async () => {
    const { vertical, beyond, overflowsY } = await bars(page);
    expect(overflowsY).toBe(true);
    expect(vertical).toBeGreaterThan(0);
    expect(Math.abs(beyond - vertical)).toBeLessThanOrEqual(ROUNDING_PX);
  }).toPass();
}

const pageOverflows = (page: Page) =>
  page.locator('html').evaluate((el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth);

test('UIX-042 the vertical scroll bar of organization mode lies outside the view, and the wheel still scrolls', async ({ page }) => {
  await openScoreInOrganization(page);
  await expectVerticalBarOutside(page);
  const viewer = page.getByTestId('org-viewer');
  const top = () => viewer.evaluate((el) => el.scrollTop);
  const start = await top();
  await viewer.hover();
  await page.mouse.wheel(0, WHEEL_PX);
  await expect.poll(top).toBeGreaterThan(start);
});

test('UIX-042 where the pages fit there is no horizontal scroll bar, also in a window of uneven width', async ({ page }) => {
  await openScoreInOrganization(page);
  for (const width of [1280, 1279, 1001]) {
    await page.setViewportSize({ width, height: 800 });
    for (const fit of ['zoom-fit-page', 'zoom-fit-width']) {
      await button(page, 'zoomLevel').click();
      await page.getByTestId(fit).click();
      await expect.poll(async () => (await bars(page)).overflowsX).toBe(false);
      expect((await bars(page)).horizontal).toBe(0);
    }
  }
});

test('UIX-042 a zoomed page keeps its horizontal scroll bar', async ({ page }) => {
  await openScoreInOrganization(page);
  await button(page, 'zoomLevel').click();
  const percent = `${Math.max(...TUNABLES.zoom.percentages)}${TUNABLES.layout.percentSign}`;
  await page.getByTestId('zoom-menu').getByRole('menuitem', { name: percent, exact: true }).click();
  await expect.poll(async () => (await bars(page)).overflowsX).toBe(true);
  expect((await bars(page)).horizontal).toBeGreaterThan(0);
  await expectVerticalBarOutside(page);
});

test('UIX-042 the window itself does not scroll in organization, annotation and settings mode', async ({ page }) => {
  await openScoreInOrganization(page);
  expect(await pageOverflows(page)).toBe(false);
  await button(page, 'modeAnnotation').click();
  await expect(page.getByTestId('slide-canvas')).toBeVisible();
  expect(await pageOverflows(page)).toBe(false);
  await button(page, 'settings').click();
  await expect(page.locator('app-settings-view')).toBeVisible();
  expect(await pageOverflows(page)).toBe(false);
});
