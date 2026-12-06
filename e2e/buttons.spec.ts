import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import { desktopTest } from './support/desktop';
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

desktopTest('UIX-049 NAV-019 a shown tooltip takes no pedal key', async ({ page }) => {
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
