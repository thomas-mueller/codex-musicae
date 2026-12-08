import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { inkLayer } from './support/annotations';
import { desktopTest } from './support/desktop';
import { PAID_URL } from './support/editions';
import { holdMouseUntil } from './support/long-press';
import { inkedPixelsNear } from './support/pixels';
import { pageBox, waitForDrawnPage } from './support/saving';
import { label, openScore, openScoreInOrganization } from './support/score';
import { toggleSettings } from './support/modes';

const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { settings: { reset: { button: string } } };

// The chosen palette colors survive a reload, which the free build switches off.
test.use({ baseURL: PAID_URL, viewport: { width: 1600, height: 700 } });

const COLOR_TOLERANCE = 3;
const STROKE_STEPS = 20;
const SWATCH = 2;

const stage = (page: Page) => page.locator('app-canvas-area .content');
const pen = (page: Page) => page.getByRole('button', { name: label('pen'), exact: true });
const swatch = (page: Page) => page.locator('app-tool-popup .swatch button').nth(SWATCH);
const chooser = (page: Page) => page.locator('app-color-chooser');

/** Long press on `target`, held until `opened` shows. */
async function longPress(target: Locator, opened: Locator): Promise<void> {
  await holdMouseUntil(target, () => expect(opened).toBeVisible());
}

const rgbOf = (locator: Locator): Promise<number[]> =>
  locator.evaluate((el) => (getComputedStyle(el).backgroundColor.match(/\d+/g) ?? []).slice(0, 3).map(Number));

async function closePopup(page: Page): Promise<void> {
  const area = (await stage(page).boundingBox())!;
  await page.mouse.click(area.x + 3, area.y + area.height / 2);
  await expect(page.locator('app-tool-popup')).toHaveCount(0);
}

desktopTest('ANN-020 UIX-023 a long press on a color opens two sliders that change that color, for the stroke and after a reload', async ({ page }) => {
  await openScoreInOrganization(page);
  await pen(page).click();
  await longPress(pen(page), page.locator('app-tool-popup'));
  const preset = await rgbOf(swatch(page).locator('.dot'));
  await longPress(swatch(page), chooser(page));
  await expect(chooser(page).locator('input[type=range]')).toHaveCount(2);
  // the middle of the color track: cyan, far from the preset green
  await chooser(page).locator('.hue').click();
  await chooser(page).locator('.done').click();
  await expect(swatch(page)).toHaveAttribute('aria-pressed', 'true');
  const changed = await rgbOf(swatch(page).locator('.dot'));
  expect(changed).not.toEqual(preset);
  await closePopup(page);

  const sheet = await pageBox(page);
  const y = sheet.y + sheet.height * 0.25;
  await page.mouse.move(sheet.x + sheet.width * 0.2, y);
  await page.mouse.down();
  await page.mouse.move(sheet.x + sheet.width * 0.6, y, { steps: STROKE_STEPS });
  await page.mouse.up();
  await expect.poll(() => inkedPixelsNear(inkLayer(page), changed, COLOR_TOLERANCE)).toBeGreaterThan(0);

  await page.reload();
  await openScore(page);
  await waitForDrawnPage(page);
  await longPress(pen(page), page.locator('app-tool-popup'));
  expect(await rgbOf(swatch(page).locator('.dot'))).toEqual(changed);
  await closePopup(page);

  await toggleSettings(page);
  await page.getByRole('button', { name: en.settings.reset.button, exact: true }).click();
  await page.getByTestId('reset-confirm').click();
  await expect(page.getByTestId('reset-dialog')).toHaveCount(0);
  await toggleSettings(page);
  await longPress(pen(page), page.locator('app-tool-popup'));
  expect(await rgbOf(swatch(page).locator('.dot'))).toEqual(preset);
});
