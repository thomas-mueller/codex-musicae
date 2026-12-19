import { expect, test, type Page } from '@playwright/test';

import { desktopTest } from './support/desktop';

import { expectSlide, openScoreInFullScreen, pastDeadTime } from './support/score';

const SWIPE_FRACTION = 0.2; // NAV-008: above the 15% minimum
const SWIPE_STEPS = 5;
const TOUCH_STEPS = 5;
const TOUCH_STEP_MS = 20;

const DESKTOP_VIEWPORT = { width: 1280, height: 800 }; // only the mouse test: the touch test runs in the viewport of the device project (@device)

const stage = (page: Page) => page.locator('app-canvas-area .content');
const shell = (page: Page) => page.locator('app-shell');

async function stageBox(page: Page) {
  const box = await stage(page).boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

/** A click at `fraction` of the stage width, vertically centered. */
async function clickAt(page: Page, fraction: number): Promise<void> {
  await pastDeadTime(page);
  const box = await stageBox(page);
  await page.mouse.click(box.x + box.width * fraction, box.y + box.height / 2);
}

/** A mouse drag by `fraction` of the stage width (negative = leftwards). */
async function swipe(page: Page, fraction: number): Promise<void> {
  await pastDeadTime(page);
  const box = await stageBox(page);
  const y = box.y + box.height / 2;
  const x0 = box.x + box.width / 2;
  await page.mouse.move(x0, y);
  await page.mouse.down();
  await page.mouse.move(x0 + box.width * fraction, y, { steps: SWIPE_STEPS });
  await page.mouse.up();
}

desktopTest('NAV-006 NAV-007 NAV-008 clicks in the tap zones and mouse swipes turn slides, the center tap leaves full screen mode', async ({ page }) => {
  await page.setViewportSize(DESKTOP_VIEWPORT);
  const n = await openScoreInFullScreen(page);
  expect(n).toBeGreaterThan(2);
  await clickAt(page, 0.9);
  await expectSlide(page, 2);
  await clickAt(page, 0.9);
  await expectSlide(page, 3);
  await clickAt(page, 0.1);
  await expectSlide(page, 2);
  await swipe(page, -SWIPE_FRACTION);
  await expectSlide(page, 3);
  await swipe(page, SWIPE_FRACTION);
  await expectSlide(page, 2);
  await clickAt(page, 0.5);
  await expect(shell(page)).toHaveAttribute('data-mode', 'organization');
});

test.describe('touch (Chromium)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'CDP touch input');

  async function touch(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
    await pastDeadTime(page); // paced like a hand: with all workers busy, a tap right after another was lost
    const cdp = await page.context().newCDPSession(page);
    const point = (p: { x: number; y: number }) => [{ x: p.x, y: p.y }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from) });
    const steps = from.x === to.x && from.y === to.y ? 0 : TOUCH_STEPS; // a tap lifts at once: waiting between down and up exceeds the tap duration on a throttled CPU (NAV-007)
    for (let i = 1; i <= steps; i++) {
      await page.waitForTimeout(TOUCH_STEP_MS);
      const f = i / steps;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point({ x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f }) });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  test('NAV-007 NAV-008 touch taps and swipes navigate', { tag: '@device' }, async ({ page }) => {
    await openScoreInFullScreen(page);
    await expect(page.getByTestId('slide-canvas')).toBeVisible(); // a tap while full screen is still being laid out can be lost
    const box = await stageBox(page);
    const y = box.y + box.height / 2;
    const at = (fraction: number) => ({ x: box.x + box.width * fraction, y });
    await touch(page, at(0.9), at(0.9));
    await expectSlide(page, 2);
    await touch(page, at(0.1), at(0.1));
    await expectSlide(page, 1);
    await touch(page, at(0.7), at(0.3));
    await expectSlide(page, 2);
    await touch(page, at(0.3), at(0.7));
    await expectSlide(page, 1);
  });
});
