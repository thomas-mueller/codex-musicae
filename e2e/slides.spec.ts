import { expect, test } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { pressRatio, ratioButton, withDocumentArea } from './support/document-area';
import { createJump } from './support/marks';
import { enterFullScreen } from './support/modes';
import { expectSlide, openScoreInFullScreen, openScoreInOrganization, slideCount, waitForFinalSlideCount } from './support/score';
import { DETECTION_TIMEOUT_MS, SCROLL_TIMEOUT_MS, scaled } from './support/timing';

const PAGE1_BOTTOM_JUNCTION = 4; // end of page 1 (4 systems per page)
const SHOW_MORE_CLICKS = 8; // 1.6 -> 0.8: clearly taller slides
const CI_JITTER = 2; // the milestone allows x2 for CI
const WARM_SETTLE_MS = scaled(4_000); // the slide of a 1000 dpi scan is drawn sharp some seconds after the first draw: wait until it is cached

test.use({ viewport: { width: 1280, height: 800 } });

test('SLD-032 SLD-013 SLD-030 higher and wider repack the slides, and reset returns to the screen ratio', async ({ page }) => {
  await openScoreInOrganization(page);
  const before = await waitForFinalSlideCount(page);
  await withDocumentArea(page, (area) => expect(ratioButton(area, 'ratioReset')).toBeDisabled());
  await pressRatio(page, 'showMore', SHOW_MORE_CLICKS);
  await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBeLessThan(before);
  const fewer = await slideCount(page);
  await pressRatio(page, 'showLess', SHOW_MORE_CLICKS);
  await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBeGreaterThan(fewer);
  await pressRatio(page, 'ratioReset');
  await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBe(before);
  await withDocumentArea(page, (area) => expect(ratioButton(area, 'ratioReset')).toBeDisabled());
});

test('SLD-033 @smoke a ratio change draws the shape of a slide on the page for a while', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressRatio(page, 'showMore');
  await expect(page.getByTestId('ratio-highlight')).toBeVisible();
  await expect(page.getByTestId('ratio-highlight')).toHaveCount(0, { timeout: TUNABLES.layout.ratioHighlightMs + SCROLL_TIMEOUT_MS });
});

test('SLD-003 SLD-012 a repeat 4 -> 0 adds slides', async ({ page }) => {
  await openScoreInOrganization(page);
  const before = await waitForFinalSlideCount(page);
  await createJump(page, PAGE1_BOTTOM_JUNCTION, 0);
  await expect(page.getByTestId('jump-marker').first()).toBeVisible();
  await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBeGreaterThan(before);
  await enterFullScreen(page);
});

/** NAV-035: counts the animations a slide change starts, as one is too short to be caught while it runs. */
for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`NAV-035 a slide change in full screen mode is animated, but not with reduced motion (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
        if (this.getAttribute('data-testid') === 'leaving-canvas') {
          const store = globalThis as unknown as { __pageTurns?: number };
          store.__pageTurns = (store.__pageTurns ?? 0) + 1;
        }
        return animate.apply(this, args);
      };
    });
    await openScoreInFullScreen(page);
    await expect(page.getByTestId('slide')).toHaveAttribute('style', /width/); // painted: before that there is nothing to turn from
    await page.keyboard.press('PageDown');
    await expectSlide(page, 2);
    const turns = () => page.evaluate(() => (globalThis as unknown as { __pageTurns?: number }).__pageTurns ?? 0);
    if (reducedMotion === 'reduce') {
      await page.waitForTimeout(TUNABLES.navigation.turnAnimation.durationMs);
      expect(await turns()).toBe(0);
    } else {
      await expect.poll(turns).toBe(1);
    }
    await expect(page.getByTestId('leaving-canvas')).toBeHidden();
  });
}

// Pixel and timing checks use the canvas and the draw calls directly: Chromium only.
test.describe('chromium', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'canvas pixel and timing checks run in Chromium');

  test('SLD-007 SLD-008 the slide canvas holds ink and paper between the grey', async ({ page }) => {
    await openScoreInFullScreen(page);
    await expect
      .poll(
        () =>
          page.getByTestId('slide-canvas').evaluate((canvas: HTMLCanvasElement) => {
            const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
            if (!data) {
              return { dark: false, light: false };
            }
            let dark = false;
            let light = false;
            for (let i = 0; i < data.length; i += 4 * 97) {
              const luminance = ((data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0)) / 3;
              dark ||= luminance < 60;
              light ||= luminance > 240;
            }
            return { dark, light };
          }),
        { timeout: DETECTION_TIMEOUT_MS },
      )
      .toEqual({ dark: true, light: true });
    // The dimmed filler (CP02-like geometry) is asserted by the unit tests of composeSlide / drawComposition: where the
    // synthetic score's filler falls cannot be hit reliably across engines.
  });

  test('NFR-001 a slide change with a warm cache draws within the budget', async ({ page }) => {
    await openScoreInFullScreen(page);
    await page.evaluate(() => {
      const w = globalThis as unknown as { __draws: number[] };
      w.__draws = [];
      const original = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
        w.__draws.push(performance.now());
        return (original as (...a: unknown[]) => void).apply(this, args);
      } as typeof original;
    });
    const draws = () => page.evaluate(() => (globalThis as unknown as { __draws: number[] }).__draws.length);
    // Visit slide 2 and come back: both slides are in the bitmap cache now.
    for (const key of ['PageDown', 'PageUp']) {
      const seen = await draws();
      await page.keyboard.press(key);
      await expect.poll(draws, { timeout: scaled(SCROLL_TIMEOUT_MS) }).toBeGreaterThan(seen);
      await page.waitForTimeout(WARM_SETTLE_MS);
    }
    const elapsed = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const w = globalThis as unknown as { __draws: number[] };
          const seen = w.__draws.length;
          const start = performance.now();
          globalThis.document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', code: 'PageDown', bubbles: true }));
          const poll = (): void => {
            if (w.__draws.length > seen) {
              requestAnimationFrame(() => resolve(performance.now() - start));
            } else {
              requestAnimationFrame(poll);
            }
          };
          poll();
        }),
    );
    expect(elapsed).toBeLessThan(TUNABLES.budgets.slideChangeP95Ms * CI_JITTER);
  });
});
