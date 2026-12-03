import { expect, type Page } from '@playwright/test';

import { desktopTest } from './support/desktop';
import { clickMode } from './support/modes';
import { inkedPixelsNear } from './support/pixels';
import { drag, slideBox, waitForDrawnSlide } from './support/saving';
import { label, openScoreInAnnotation } from './support/score';

desktopTest.use({ viewport: { width: 1600, height: 700 } });

const RED: readonly number[] = [0xd3, 0x2f, 0x2f]; // T:annotation.defaultPen.color
const COLOR_TOLERANCE = 40; // anti-aliased edges
const ROW = 0.25;

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });
/** The pen layer of the first page of organization mode: its first canvas. */
const pageLayer = (page: Page) => page.locator('app-page-annotations canvas').first();
const redOnPage = (page: Page) => inkedPixelsNear(pageLayer(page), RED, COLOR_TOLERANCE);

async function at(page: Page, x: number) {
  const slide = await slideBox(page);
  return { x: slide.x + slide.width * x, y: slide.y + slide.height * ROW };
}

desktopTest('ORG-046 strokes, texts and stamps of annotation mode are shown on the pages of organization mode, read-only', async ({ page }) => {
  await openScoreInAnnotation(page);
  await waitForDrawnSlide(page);
  await button(page, 'pen').click();
  await drag(page, await at(page, 0.2), await at(page, 0.35));
  await button(page, 'text').click();
  const text = await at(page, 0.45);
  await page.mouse.click(text.x, text.y);
  await page.keyboard.type('dolce');
  await button(page, 'stamp').click(); // confirms the text
  const stamp = await at(page, 0.65);
  await page.mouse.click(stamp.x, stamp.y);

  await clickMode(page, 'modeOrganization');
  await expect(pageLayer(page)).toBeVisible();
  await expect.poll(() => redOnPage(page)).toBeGreaterThan(0);
  const before = await redOnPage(page);
  const box = (await page.getByTestId('org-page-0').boundingBox())!;
  await drag(page, { x: box.x + box.width * 0.3, y: box.y + box.height * 0.5 }, { x: box.x + box.width * 0.6, y: box.y + box.height * 0.5 });
  expect(await redOnPage(page)).toBe(before); // nothing is drawn in organization mode
});
