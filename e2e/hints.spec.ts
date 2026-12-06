import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { toggleSettings } from './support/modes';
import { forceFileInput, label, openScore } from './support/score';

// V2-M16 S1 (DEC-241), default base URL = the production web build: the hints in free and web.
const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { hints: Record<string, string>; settings: { hints: { label: string } } };
const HINTS_KEY = `${TUNABLES.persistence.keyPrefix}${TUNABLES.persistence.hintsKey}`;
const SETTING_KEY = `${TUNABLES.persistence.keyPrefix}setting.showHints`;
const bubble = (page: Page) => page.getByTestId('hint-bubble');

desktopTest('HNT-001 HNT-002 HNT-006 HNT-007 the first hint explains the open button, lies inside the screen and not over it, and a tap closes it', async ({ page }) => {
  await forceFileInput(page);
  await page.goto('/');
  await expect(bubble(page)).toContainText(en.hints['openFile']!);
  const box = (await bubble(page).boundingBox())!;
  const button = (await page.getByRole('button', { name: label('openFile'), exact: true }).boundingBox())!;
  const viewport = page.viewportSize()!;
  const margin = TUNABLES.hints.marginPx;
  expect(box.x).toBeGreaterThanOrEqual(margin);
  expect(box.y).toBeGreaterThanOrEqual(margin);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width - margin);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height - margin);
  const overlaps = box.x < button.x + button.width && button.x < box.x + box.width && box.y < button.y + button.height && button.y < box.y + box.height;
  expect(overlaps).toBe(false);
  await page.mouse.click(viewport.width / 2, viewport.height / 2);
  await expect(bubble(page)).toHaveCount(0);
});

desktopTest('HNT-002 the next hint follows when a file is opened, and a hint that was closed does not come again', async ({ page }) => {
  await forceFileInput(page);
  await page.goto('/');
  await expect(bubble(page)).toContainText(en.hints['openFile']!);
  await openScore(page);
  await expect(bubble(page)).toContainText(en.hints['detectionProgress']!.slice(0, 20));
  await expect(bubble(page)).not.toContainText(en.hints['openFile']!);
});

desktopTest('HNT-009 HNT-005 HNT-004 close-all cancels the hints, a reload shows none, a new version shows them again', async ({ page }) => {
  await forceFileInput(page);
  await page.goto('/');
  await bubble(page).getByRole('button').click();
  await expect(bubble(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate((key) => globalThis.localStorage.getItem(key), SETTING_KEY)).toBe('false');
  await page.reload();
  await expect(bubble(page)).toHaveCount(0);
  // an older version in the memory switches the hints on again
  await page.evaluate(([key, value]) => globalThis.localStorage.setItem(key!, value!), [HINTS_KEY, JSON.stringify({ version: 'v0.0.0' })]);
  await page.reload();
  await expect(bubble(page)).toContainText(en.hints['openFile']!);
});

desktopTest('HNT-004 "Show hints" switched on in the settings shows the hints at the next load, not at once', async ({ page }) => {
  await forceFileInput(page);
  await page.goto('/');
  await bubble(page).getByRole('button').click(); // close all: the switch goes off
  await expect(bubble(page)).toHaveCount(0);
  await toggleSettings(page);
  const hintsSwitch = page.getByRole('switch', { name: en.settings.hints.label });
  await expect(hintsSwitch).toHaveAttribute('aria-checked', 'false');
  await hintsSwitch.click();
  await expect(hintsSwitch).toHaveAttribute('aria-checked', 'true');
  await toggleSettings(page);
  await page.waitForTimeout(TUNABLES.hints.autoHideMs / 2);
  await expect(bubble(page)).toHaveCount(0);
  await page.reload();
  await expect(bubble(page)).toContainText(en.hints['openFile']!);
});

desktopTest('HNT-011 a hint shows its place among all of them', async ({ page }) => {
  await forceFileInput(page);
  await page.goto('/');
  await expect(bubble(page)).toContainText('1/10');
});

desktopTest('HNT-002 HNT-004 while the switch is on every load shows the hints again, whatever was seen before', async ({ page }) => {
  await forceFileInput(page);
  await page.goto('/');
  await expect(bubble(page)).toContainText(en.hints['openFile']!);
  await page.mouse.click(10, page.viewportSize()!.height / 2);
  await expect(bubble(page)).toHaveCount(0);
  await page.reload();
  await expect(bubble(page)).toContainText(en.hints['openFile']!);
});
