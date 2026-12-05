import { expect, test, type Page } from '@playwright/test';

import { desktopTest } from './support/desktop';

import { openScoreInAnnotation } from './support/score';

const NOTCH = 100;
const SETTLE_MS = 600; // longer than the wheel cooldown
const ZOOM_NOTCHES = 5;
const SWIPE_FRACTION = 0.2;
const TOUCH_STEPS = 5;
const TOUCH_STEP_MS = 20;
const PINCH_START = 60;
const PINCH_END = 240;

test.use({ viewport: { width: 1280, height: 800 } });

const stage = (page: Page) => page.locator('app-canvas-area .content');
const indicator = (page: Page) => page.locator('app-bottom-bar .indicator');

async function center(page: Page) {
  const box = (await stage(page).boundingBox())!;
  return { box, x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const transform = (page: Page): Promise<string> => page.getByTestId('slide').evaluate((el) => (el as HTMLElement).style.transform);
const zoomOf = async (page: Page): Promise<number> => Number(/scale\(([\d.]+)\)/.exec(await transform(page))?.[1] ?? 1);

async function wheel(page: Page, deltaY: number, ctrl = false): Promise<void> {
  if (ctrl) {
    await page.keyboard.down('Control');
  }
  await page.mouse.wheel(0, deltaY);
  if (ctrl) {
    await page.keyboard.up('Control');
  }
}

async function zoomIn(page: Page): Promise<void> {
  const { x, y } = await center(page);
  await page.mouse.move(x, y);
  for (let i = 0; i < ZOOM_NOTCHES; i++) {
    await wheel(page, -NOTCH, true);
  }
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(1);
}

async function swipe(page: Page, fraction: number): Promise<void> {
  const { box, x, y } = await center(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + box.width * fraction, y, { steps: 5 });
  await page.mouse.up();
}

desktopTest('NAV-011 NAV-012 NAV-009 NAV-033 a wheel notch turns a slide; zoomed, wheel and swipe do not; Ctrl keys zoom the slide', async ({ page }) => {
  const n = await openScoreInAnnotation(page);
  const { x, y } = await center(page);
  await page.mouse.move(x, y);
  await wheel(page, NOTCH);
  await expect(indicator(page)).toHaveText(`2 / ${n}`);
  await zoomIn(page);
  const zoomed = await transform(page);
  await page.waitForTimeout(SETTLE_MS); // past the cooldown of the notch above
  await wheel(page, NOTCH);
  await expect.poll(() => transform(page)).not.toBe(zoomed); // it panned
  await swipe(page, -SWIPE_FRACTION);
  await page.waitForTimeout(SETTLE_MS);
  await expect(indicator(page)).toHaveText(`2 / ${n}`);
  await page.keyboard.press('Control+Digit0');
  await expect.poll(() => zoomOf(page)).toBe(1);
  await page.keyboard.press('Control+Equal');
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(1);
  await page.keyboard.press('Control+Minus');
  await expect.poll(() => zoomOf(page)).toBe(1);
});

test.describe('touch (Chromium)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'CDP touch input');

  test('NAV-034 a pinch zooms the slide and a one-finger swipe then pans instead of turning', async ({ page }) => {
    const n = await openScoreInAnnotation(page);
    const { x, y } = await center(page);
    const cdp = await page.context().newCDPSession(page);
    const points = (half: number) => [{ x: x - half, y, id: 1 }, { x: x + half, y, id: 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(PINCH_START) });
    for (let i = 1; i <= TOUCH_STEPS; i++) {
      await page.waitForTimeout(TOUCH_STEP_MS);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(PINCH_START + ((PINCH_END - PINCH_START) * i) / TOUCH_STEPS) });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => zoomOf(page)).toBeGreaterThan(1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + 200, y }] });
    for (let i = 1; i <= TOUCH_STEPS; i++) {
      await page.waitForTimeout(TOUCH_STEP_MS);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 200 - (400 * i) / TOUCH_STEPS, y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(indicator(page)).toHaveText(`1 / ${n}`);
  });
});
