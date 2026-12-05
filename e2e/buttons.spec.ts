import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { clickMode } from './support/modes';
import { holdMouseUntil } from './support/long-press';
import { label, openScoreInAnnotation } from './support/score';

/** What the app decides about its buttons, tooltips and toggles while someone plays with a pedal. */
const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { tooltip: Record<string, string> };

test.use({ viewport: { width: 1280, height: 800 } });

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });
const indicator = (page: Page) => page.locator('app-bottom-bar .indicator');

test.beforeEach(({ browserName, isMobile }) => {
  test.skip(isMobile, `mouse and keys: desktop projects (${browserName})`);
});

test('NAV-018 NAV-019 UIX-048 after pressing a toggle the arrow keys turn the slide and choose nothing', async ({ page }) => {
  const n = await openScoreInAnnotation(page);
  const pen = button(page, 'pen');
  await pen.click();
  let slide = 1;
  for (const key of ['ArrowRight', 'ArrowDown', 'PageDown']) {
    await page.keyboard.press(key);
    slide++;
    await expect(indicator(page)).toHaveText(`${slide} / ${n}`);
    await expect(pen).toHaveAttribute('aria-pressed', 'true');
  }
  const mode = button(page, 'modeAnnotation');
  await mode.click();
  await page.keyboard.press('ArrowLeft');
  await expect(indicator(page)).toHaveText(`${slide - 1} / ${n}`);
  await expect(mode).toHaveAttribute('aria-pressed', 'true');
});

test('UIX-049 NAV-019 a shown tooltip takes no pedal key', async ({ page }) => {
  const n = await openScoreInAnnotation(page);
  await button(page, 'pen').hover();
  await expect(page.getByText(en.tooltip['pen']!, { exact: true }).filter({ visible: true })).toBeVisible();
  await page.keyboard.press('PageDown');
  await expect(indicator(page)).toHaveText(`2 / ${n}`);
});

test('UIX-022 ANN-002 a long press on a tool opens its settings and switches nothing off', async ({ page }) => {
  await openScoreInAnnotation(page);
  const pen = button(page, 'pen');
  await pen.click();
  await holdMouseUntil(pen, () => expect(page.locator('app-tool-popup')).toBeVisible());
  await expect(pen).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('app-tool-popup')).toBeVisible();
});

test('UIX-047 every tool button is as high as a finger needs it, the stamp no wider than the others', async ({ page }) => {
  await openScoreInAnnotation(page);
  const boxes = await Promise.all(['highlighter', 'pen', 'stamp', 'eraser'].map(async (key) => (await button(page, key).boundingBox())!));
  for (const box of boxes) {
    expect(box.height).toBeGreaterThanOrEqual(TUNABLES.layout.minTouchTargetPx - 1);
    expect(Math.abs(box.width - boxes[0]!.width)).toBeLessThanOrEqual(1);
  }
});

test('UIX-047 the compact bar of the organization mode fits a narrow window', async ({ page }) => {
  await openScoreInAnnotation(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await clickMode(page, 'modeOrganization');
  const last = (await button(page, 'fitWidth').boundingBox())!;
  expect(last.x + last.width).toBeLessThanOrEqual(360);
});
