import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { inkedPixelsNear } from './support/pixels';
import { label, openScoreInAnnotation } from './support/score';

test.use({ viewport: { width: 1600, height: 700 } });

const LONG_PRESS_MARGIN_MS = 200;
const COLOR_TOLERANCE = 3;
const STROKE_STEPS = 20;
const PEN_RGB = [0xd3, 0x2f, 0x2f]; // T:annotation.defaultPen.color

type Tool = 'pen' | 'highlighter';

const stage = (page: Page) => page.locator('app-canvas-area .content');
const tool = (page: Page, key: Tool) => page.getByRole('button', { name: label(key), exact: true });
const thinner = (page: Page) => page.locator('app-tool-popup .thinner');
const thicker = (page: Page) => page.locator('app-tool-popup .thicker');
const cursor = (page: Page) => page.locator('app-stroke-cursor');
const stageCursor = (page: Page) => stage(page).evaluate((el) => (el as HTMLElement).style.cursor);

async function openPopup(page: Page, key: Tool): Promise<void> {
  await tool(page, key).hover();
  await page.mouse.down();
  await page.waitForTimeout(TUNABLES.layout.longPressMs + LONG_PRESS_MARGIN_MS);
  await page.mouse.up();
  await expect(page.locator('app-tool-popup')).toHaveCount(1);
}

async function closePopup(page: Page): Promise<void> {
  const area = (await stage(page).boundingBox())!;
  await page.mouse.click(area.x + 3, area.y + area.height / 2);
  await expect(page.locator('app-tool-popup')).toHaveCount(0);
}

/** Taps a button until it is at its limit: as often as the widest range has steps; a disabled button ignores the rest. */
async function toLimit(button: ReturnType<typeof thinner>): Promise<void> {
  const { min, max, step } = TUNABLES.annotation.penWidth;
  for (let i = 0; i < Math.ceil((max - min) / step); i++) {
    await button.dispatchEvent('click');
  }
  await expect(button).toHaveAttribute('aria-disabled', 'true');
}

async function start(page: Page, key: Tool): Promise<void> {
  await openScoreInAnnotation(page);
  await tool(page, key).click();
  await expect(tool(page, key)).toHaveAttribute('aria-pressed', 'true');
}

async function drawLine(page: Page, heightFraction: number): Promise<void> {
  const slide = (await page.getByTestId('slide-canvas').boundingBox())!;
  const y = slide.y + slide.height * heightFraction;
  await page.mouse.move(slide.x + slide.width * 0.2, y);
  await page.mouse.down();
  await page.mouse.move(slide.x + slide.width * 0.6, y, { steps: STROKE_STEPS });
  await page.mouse.up();
}

const inked = (page: Page): Promise<number> => inkedPixelsNear(page.getByTestId('ink-canvas'), PEN_RGB, COLOR_TOLERANCE);

desktopTest('ANN-022 ANN-023 thicker and thinner change the stroke and are disabled at the limits', async ({ page }) => {
  await start(page, 'pen');
  await drawLine(page, 0.25);
  await expect.poll(() => inked(page)).toBeGreaterThan(0);
  const normal = await inked(page);
  await openPopup(page, 'pen');
  await toLimit(thicker(page));
  await expect(thinner(page)).not.toHaveAttribute('aria-disabled', 'true');
  await closePopup(page);
  await drawLine(page, 0.5);
  // the thick line adds far more pixels than the first, thin one
  await expect.poll(() => inked(page)).toBeGreaterThan(normal * 3);
  await openPopup(page, 'pen');
  await toLimit(thinner(page));
  await expect(thicker(page)).not.toHaveAttribute('aria-disabled', 'true');
});

desktopTest('ANN-046 the pen has a pencil on its tip; the highlighter a circle that grows with the zoom', async ({ page }) => {
  await start(page, 'pen');
  const area = (await stage(page).boundingBox())!;
  const centre = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  await page.mouse.move(centre.x, centre.y);
  expect(await stageCursor(page)).toBe('none');
  const pencil = cursor(page).locator('app-icon');
  await expect(pencil).toBeVisible();
  // the pencil lies up and to the right of the point it draws at
  const box = (await pencil.boundingBox())!;
  expect(box.x + box.width / 2).toBeGreaterThan(centre.x);
  expect(box.y + box.height / 2).toBeLessThan(centre.y);

  await tool(page, 'highlighter').click();
  await page.mouse.move(centre.x, centre.y);
  await expect(cursor(page)).toBeVisible();
  await expect(pencil).toBeHidden();
  const fitted = (await cursor(page).boundingBox())!;
  expect(fitted.x + fitted.width / 2).toBeCloseTo(centre.x, 0);
  expect(fitted.y + fitted.height / 2).toBeCloseTo(centre.y, 0);
  await page.getByRole('button', { name: label('zoomIn'), exact: true }).click();
  await page.mouse.move(centre.x, centre.y);
  await expect.poll(async () => (await cursor(page).boundingBox())?.width ?? 0).toBeGreaterThan(fitted.width);
});

test.describe('touch screen', () => {
  // Only a mobile context reports a coarse pointer, and only Chromium emulates one on a desktop project.
  test.use({ hasTouch: true, isMobile: true });
  test.skip(({ browserName }) => browserName !== 'chromium', 'coarse pointer emulation');

  test('ANN-027 a change of thickness shows the stroke in the middle for a moment', async ({ page }) => {
    await start(page, 'highlighter');
    await openPopup(page, 'highlighter');
    await thicker(page).click();
    const preview = page.getByTestId('stroke-preview');
    await expect(preview).toBeVisible();
    await expect(preview).toHaveCount(0, { timeout: TUNABLES.annotation.previewMs * 3 });
  });
});
