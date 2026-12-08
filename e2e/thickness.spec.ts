import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { inkLayer } from './support/annotations';
import { desktopTest } from './support/desktop';
import { holdMouseUntil } from './support/long-press';
import { inkedPixelsNear } from './support/pixels';
import { pageBox } from './support/saving';
import { label, openScoreInOrganization } from './support/score';

test.use({ viewport: { width: 1600, height: 700 } });

const COLOR_TOLERANCE = 3;
const STROKE_STEPS = 20;
const PEN_RGB = [0xd3, 0x2f, 0x2f]; // T:annotation.defaultPen.color

type Tool = 'pen' | 'highlighter';

const stage = (page: Page) => page.locator('app-canvas-area .content');
const tool = (page: Page, key: Tool) => page.getByRole('button', { name: label(key), exact: true });
const thinner = (page: Page) => page.locator('app-tool-popup .thinner');
const thicker = (page: Page) => page.locator('app-tool-popup .thicker');

async function openPopup(page: Page, key: Tool): Promise<void> {
  await holdMouseUntil(tool(page, key), () => expect(page.locator('app-tool-popup')).toHaveCount(1));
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
  await openScoreInOrganization(page);
  await tool(page, key).click();
  await expect(tool(page, key)).toHaveAttribute('aria-pressed', 'true');
}

async function drawLine(page: Page, heightFraction: number): Promise<void> {
  const sheet = await pageBox(page);
  const y = sheet.y + sheet.height * heightFraction;
  await page.mouse.move(sheet.x + sheet.width * 0.2, y);
  await page.mouse.down();
  await page.mouse.move(sheet.x + sheet.width * 0.6, y, { steps: STROKE_STEPS });
  await page.mouse.up();
}

const inked = (page: Page): Promise<number> => inkedPixelsNear(inkLayer(page), PEN_RGB, COLOR_TOLERANCE);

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
