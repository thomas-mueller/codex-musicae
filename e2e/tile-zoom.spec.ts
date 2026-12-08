import { expect, test, type CDPSession, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { seededRandom } from '../src/testing/seeded-random';
import { load, openScoreWithProbe, settleTiles, tileViolations } from './support/tiles';
import { scaled } from './support/timing';

const TILE_TEST_TIMEOUT_MS = scaled(300_000); // deep zooms render from the source scan, slowly in the unoptimized build
const NOTCH = 100;
const NOTCHES_TO_LIMIT = 30;
const PAN = 4000; // more than the zoomed page: the scroll stops at its edge
const NOTCHES_BACK = 1; // a level close below the limit, still beyond the working resolution
const AFTER_SETTLE_MS = TUNABLES.rendering.zoomSettleMs + 20; // the new scale has just settled, its tiles are still rendering
const TOUCH_SEED = 14;
const TOUCH_ROUNDS = 6;
const TOUCH_STEPS = 5;
const TOUCH_STEP_MS = 20;
const SMALLEST_BUCKET_GB = 1;
const TABLET = { width: 1280, height: 800 };
const TABLET_PIXEL_RATIO = 2.25;
test.use({ viewport: TABLET });
test.setTimeout(TILE_TEST_TIMEOUT_MS);
test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName !== 'chromium' || testInfo.project.name !== 'chromium', 'tile inspection and CDP touch input: desktop Chromium');
});

async function center(page: Page): Promise<{ x: number; y: number }> {
  const box = (await page.locator('app-canvas-area .content').boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Ctrl+wheel `notches` times, negative zooms in; many notches end at the zoom limit, exactly the same level every time. */
async function wheelZoom(page: Page, notches: number): Promise<void> {
  const { x, y } = await center(page);
  await page.mouse.move(x, y);
  await page.keyboard.down('Control');
  for (let i = 0; i < Math.abs(notches); i++) {
    await page.mouse.wheel(0, Math.sign(notches) * NOTCH);
  }
  await page.keyboard.up('Control');
}

async function expectGoodTiles(page: Page, step: string): Promise<void> {
  await settleTiles(page);
  expect(await tileViolations(page), step).toEqual([]);
}

test('NFR-022 organization: zooming away and back while tiles are still rendering leaves none blank', async ({ page }) => {
  await openScoreWithProbe(page);
  await settleTiles(page);
  // Both levels are beyond the working resolution and neither was rendered before: their tiles come from the source scan.
  // The case of the unit test (a cancelled tile kept for a scale) was not reached in a browser: this one guards the sequence.
  await wheelZoom(page, -NOTCHES_TO_LIMIT);
  await page.waitForTimeout(AFTER_SETTLE_MS);
  await wheelZoom(page, NOTCHES_BACK);
  await page.waitForTimeout(AFTER_SETTLE_MS);
  await wheelZoom(page, -NOTCHES_TO_LIMIT);
  await expectGoodTiles(page, 'back at the zoom limit');
});

test('NFR-021 organization: a deep zoom followed by wheel and page scrolling keeps the tiles right', async ({ page }) => {
  await openScoreWithProbe(page);
  await settleTiles(page);
  await wheelZoom(page, -NOTCHES_TO_LIMIT);
  await expectGoodTiles(page, 'deep zoom');
  const { x, y } = await center(page);
  await page.mouse.move(x, y);
  for (const [dx, dy] of [[PAN, 0], [0, 900], [-700, 2500], [0, -1200]] as const) {
    await page.mouse.wheel(dx, dy);
    await expectGoodTiles(page, `wheel ${dx},${dy}`);
  }
  await page.keyboard.press('PageDown');
  await page.keyboard.press('PageDown');
  await expectGoodTiles(page, 'page steps');
});

/** Two fingers from one pair of positions to another, as a pinch or a two-finger pan. */
async function twoFingers(cdp: CDPSession, page: Page, from: readonly [number, number][], to: readonly [number, number][]): Promise<void> {
  const at = (t: number) => from.map(([x, y], i) => ({ x: x + (to[i]![0] - x) * t, y: y + (to[i]![1] - y) * t, id: i + 1 }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let step = 1; step <= TOUCH_STEPS; step++) {
    await page.waitForTimeout(TOUCH_STEP_MS);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step / TOUCH_STEPS) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Seeded pinches and two-finger pans, some settled and some interrupted by the next one. */
async function touchRounds(page: Page, seed: number): Promise<void> {
  const random = seededRandom(seed);
  const cdp = await page.context().newCDPSession(page);
  const { x, y } = await center(page);
  const pair = (cx: number, cy: number, half: number): [number, number][] => [[cx - half, cy], [cx + half, cy]];
  for (let round = 1; round <= TOUCH_ROUNDS; round++) {
    const zoomIn = round <= 2 || random.chance(0.6);
    await twoFingers(cdp, page, pair(x, y, zoomIn ? 50 : 250), pair(x, y, zoomIn ? 250 : 120));
    if (random.chance(0.5)) {
      await page.waitForTimeout(AFTER_SETTLE_MS + random.below(300));
    }
    await twoFingers(cdp, page, pair(x, y, 100), pair(x + random.below(600) - 300, y + random.below(400) - 200, 100));
    await expectGoodTiles(page, `seed ${seed}, round ${round}`);
  }
}

test.describe('tablet with touch, a high pixel ratio and little memory', () => {
  test.use({ viewport: TABLET, hasTouch: true, isMobile: true, deviceScaleFactor: TABLET_PIXEL_RATIO });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((gb) => Object.defineProperty(globalThis.navigator, 'deviceMemory', { value: gb, configurable: true }), SMALLEST_BUCKET_GB);
  });

  test('NFR-021 NFR-022 organization: pinch and two-finger pan', async ({ page }) => {
    await openScoreWithProbe(page);
    await settleTiles(page);
    await touchRounds(page, TOUCH_SEED);
    console.log(`touch organization: ${JSON.stringify(await load(page))}`);
  });
});
