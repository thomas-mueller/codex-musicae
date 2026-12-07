import { expect, test, type Page } from '@playwright/test';

import { button, savedCopy } from './support/annotations';
import { desktopTest } from './support/desktop';
import { PAID_URL } from './support/editions';
import { holdMouseUntil } from './support/long-press';
import { inkedPixelsNear } from './support/pixels';
import { enterFullScreen } from './support/modes';
import { drag, forceFilePaths, openPdf, RED } from './support/saving';
import { enterOrganization, scoreBytes, waitForBars } from './support/score';

test.use({ baseURL: PAID_URL, viewport: { width: 1600, height: 700 } });

const COLOR_TOLERANCE = 40; // anti-aliased edges
const SWIPE_STEPS = 10;

/** The pen layer of the first page: its first canvas. */
const pageLayer = (page: Page) => page.locator('app-page-annotations canvas').first();
const redOnPage = (page: Page) => inkedPixelsNear(pageLayer(page), RED, COLOR_TOLERANCE);
const firstPage = async (page: Page) => (await page.getByTestId('org-page-0').boundingBox())!;

async function openPages(page: Page, bytes: Uint8Array | Buffer = scoreBytes): Promise<void> {
  await forceFilePaths(page);
  await page.goto('/');
  await openPdf(page, bytes, 'score.pdf');
  await enterOrganization(page);
  await waitForBars(page);
}

desktopTest('ANN-062 ORG-067 a stroke drawn on a page shows there and on the slide, and is there again after saving', async ({ page }) => {
  await openPages(page);
  await button(page, 'pen').click();
  await expect(page.getByTestId('system-label')).toHaveCount(0); // the clean page
  await expect(button(page, 'undo')).toHaveCount(2); // UIX-033: one in each strip
  const box = await firstPage(page);
  // from top to bottom, so that it crosses the system of the page
  await drag(page, { x: box.x + box.width * 0.3, y: box.y + box.height * 0.05 }, { x: box.x + box.width * 0.3, y: box.y + box.height * 0.95 });
  await expect.poll(() => redOnPage(page)).toBeGreaterThan(0);

  const saved = await savedCopy(page);
  expect(saved.ink.map((stroke) => stroke.pageIndex)).toEqual([0]);

  await enterFullScreen(page);
  await expect.poll(() => inkedPixelsNear(page.getByTestId('ink-canvas'), RED, COLOR_TOLERANCE)).toBeGreaterThan(0);

  await openPages(page, saved.bytes);
  await expect.poll(() => redOnPage(page)).toBeGreaterThan(0);
});

desktopTest('ANN-062 stroke after stroke is drawn: a mouse drag selects nothing that the next one would drag', async ({ page }) => {
  await openPages(page);
  await button(page, 'pen').click();
  const box = await firstPage(page);
  const line = (row: number) => drag(page, { x: box.x + box.width * 0.2, y: box.y + box.height * row }, { x: box.x + box.width * 0.6, y: box.y + box.height * row });
  await line(0.3);
  await button(page, 'highlighter').click(); // a press outside the pages, then back onto them
  await line(0.3);
  await line(0.3);
  expect((await savedCopy(page)).ink).toHaveLength(3);
});

desktopTest('UIX-056 the settings of a drawing tool open on the side of the pages, not over the sidenav', async ({ page }) => {
  await openPages(page);
  const pen = button(page, 'pen');
  await holdMouseUntil(pen, () => expect(page.getByTestId('tool-settings')).toBeVisible());
  const panel = (await page.getByTestId('tool-settings').boundingBox())!;
  expect(panel.x + panel.width).toBeLessThanOrEqual((await pen.boundingBox())!.x + 1);
});

test.describe('real touch', () => {
  test.use({ hasTouch: true });

  /** One finger upwards over the first page, as the browser sees a real one, so that its own panning applies. */
  async function swipeUp(page: Page): Promise<void> {
    const cdp = await page.context().newCDPSession(page);
    const box = await firstPage(page);
    const x = box.x + box.width / 2;
    const from = box.y + box.height * 0.8;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] });
    for (let i = 1; i <= SWIPE_STEPS; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from - (box.height * 0.6 * i) / SWIPE_STEPS }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  }

  test('ANN-062 NAV-028 with a drawing tool one finger draws and the pages do not move; without it the finger scrolls', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'real touch input is sent through the Chrome protocol');
    await openPages(page);
    const scrolled = () => page.getByTestId('org-viewer').evaluate((element) => element.scrollTop);
    await button(page, 'pen').click();
    await swipeUp(page);
    await expect.poll(() => redOnPage(page)).toBeGreaterThan(0);
    expect(await scrolled()).toBe(0);
    await button(page, 'pen').click();
    await swipeUp(page);
    await expect.poll(scrolled).toBeGreaterThan(0);
  });
});
