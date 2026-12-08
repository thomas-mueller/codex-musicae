import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

import { HINT_IDS, hintsFor, type HintId } from '../src/app/core/hints';
import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { toggleSettings } from './support/modes';
import { forceFileInput, label, openScore } from './support/score';
import { DETECTION_TIMEOUT_MS } from './support/timing';

// V2-M16 S1 (DEC-241), default base URL = the production web build: the hints in free and web.
const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { hints: Record<string, string>; settings: { hints: { label: string } } };
const HINTS_KEY = `${TUNABLES.persistence.keyPrefix}${TUNABLES.persistence.hintsKey}`;
const SETTING_KEY = `${TUNABLES.persistence.keyPrefix}setting.showHints`;
const bubble = (page: Page) => page.getByTestId('hint-bubble');
/** A press that lasts a few frames. */
const HELD_PRESS_MS = 150;

test.use({ storageState: { cookies: [], origins: [] } }); // here the hints are on (the config switches them off)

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
  await bubble(page).getByRole('button').click({ delay: HELD_PRESS_MS }); // as a hand presses: the app draws in between
  await expect(bubble(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate((key) => globalThis.localStorage.getItem(key), SETTING_KEY)).toBe('false');
  await page.reload();
  await expect(bubble(page)).toHaveCount(0);
  // another version in the memory switches the hints on again; not a version number: without git tags (CI) the app is v0.0.0
  await page.evaluate(([key, value]) => globalThis.localStorage.setItem(key!, value!), [HINTS_KEY, JSON.stringify({ version: 'an older one' })]);
  await page.reload();
  await expect(bubble(page)).toContainText(en.hints['openFile']!);
});

desktopTest('HNT-004 "Show hints" switched on in the settings shows the hints at the next load, not at once', async ({ page }) => {
  await forceFileInput(page);
  await page.goto('/');
  await bubble(page).getByRole('button').click({ delay: HELD_PRESS_MS }); // close all: the switch goes off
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
  await expect(bubble(page)).toContainText('1/8');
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

/** The controls a hint refers to: all of them must stay free, also the neighbors in its strip or group. HNT-007 */
const REFERS_TO: Readonly<Record<HintId, string>> = {
  openFile: 'app-file-bar button',
  detectionProgress: '[data-area="bottom"] button, [data-area="bottom"] mat-slider, [data-area="bottom"] .indicator, [data-testid="detect-line"]',
  detectionTools: 'app-tool-area button',
  markTools: 'app-tool-area button',
  markJump: 'app-tool-area button',
  markBreak: 'app-tool-area button',
  toolsOrganization: 'app-tool-area button',
  penColor: 'app-tool-area[data-tools="drawing"] button',
  slideMode: 'app-canvas-area button.full-screen',
};

/** The hint the bubble shows now, found by its text. */
async function shownHint(page: Page): Promise<HintId> {
  const text = (await bubble(page).textContent())!;
  return HINT_IDS.find((id) => text.includes(en.hints[id]!))!;
}

/** The controls of the shown hint that the bubble lies on, and "outside" when it leaves its margin to the window. */
async function faults(page: Page, id: HintId): Promise<string[]> {
  const box = (await bubble(page).boundingBox())!;
  const viewport = page.viewportSize()!;
  const margin = TUNABLES.hints.marginPx - 1; // rounding
  const found: string[] = [];
  if (box.x < margin || box.y < margin || box.x + box.width > viewport.width - margin || box.y + box.height > viewport.height - margin) {
    found.push(`${id}: outside ${JSON.stringify(box)}`);
  }
  for (const control of await page.locator(REFERS_TO[id]).all()) {
    const other = await control.boundingBox();
    if (other && box.x < other.x + other.width && other.x < box.x + box.width && box.y < other.y + other.height && other.y < box.y + box.height) {
      found.push(`${id}: over ${(await control.getAttribute('aria-label')) ?? (await control.evaluate((e) => e.tagName))}`);
    }
  }
  return found;
}

/** Looks at each hint that shows, closing it as a tap would, up to and including the last one. */
async function walk(page: Page, last: HintId, seen: HintId[], found: string[]): Promise<void> {
  let id: HintId;
  do {
    await expect(bubble(page)).toBeVisible({ timeout: DETECTION_TIMEOUT_MS });
    id = await shownHint(page);
    seen.push(id);
    found.push(...(await faults(page, id)));
    if (id === 'markJump') await expect(page.getByTestId('tool-jump')).toHaveClass(/cm-hint-target/); // HNT-001
    await page.evaluate(() => globalThis.document.dispatchEvent(new PointerEvent('pointerdown'))); // closes it, touching nothing
    await expect(bubble(page).filter({ hasText: en.hints[id]! })).toHaveCount(0);
  } while (id !== last);
}

const LAYOUTS = [
  { name: 'a desktop window', viewport: { width: 1280, height: 800 } },
  { name: 'a low wide window', viewport: { width: 1280, height: TUNABLES.layout.compactMaxHeightPx } },
  { name: 'a tablet upright', viewport: { width: 800, height: 1280 } },
  { name: 'a phone upright', viewport: { width: 360, height: 640 } },
  { name: 'a phone sideways', viewport: { width: 740, height: 360 } },
  { name: 'the minimum width', viewport: { width: TUNABLES.layout.minSupportedWidthPx, height: 568 } },
];

for (const { name, viewport } of LAYOUTS) {
  test.describe(name, () => {
    test.use({ viewport });

    desktopTest(`HNT-007 no hint lies over the controls it refers to or leaves the screen: ${name}`, async ({ page }) => {
      const seen: HintId[] = [];
      const found: string[] = [];
      await forceFileInput(page);
      await page.goto('/');
      await expect(bubble(page)).toBeVisible();
      seen.push(await shownHint(page));
      found.push(...(await faults(page, 'openFile')));
      await openScore(page);
      await walk(page, 'slideMode', seen, found);
      const compact = viewport.width < TUNABLES.layout.compactMaxWidthPx || viewport.height < TUNABLES.layout.compactMaxHeightPx;
      // the progress hint shows only while detection runs, which may be over before it is looked at
      const expected = hintsFor(compact).filter((id) => id !== 'detectionProgress');
      expect(expected.filter((id) => !seen.includes(id))).toEqual([]);
      expect(found).toEqual([]);
    });
  });
}

