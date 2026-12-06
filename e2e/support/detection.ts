import { expect, type Locator, type Page } from '@playwright/test';

import { TUNABLES } from '../../src/config/tunables';
import { holdMouseUntil } from './long-press';
import { openTools } from './overlays';
import { RETRY_TIMEOUT_MS } from './timing';

/** Compact layouts leave out the total. */
const OPEN_COUNTER = /^\d+ \/ \d+\+( \/ \d+)?$/;
const CLOSED_COUNTER = /^\d+ \/ \d+$/;
const counter = (page: Page): Locator => page.locator('app-bottom-bar .indicator');

/** A detection tool of organization mode (DET-039): in the strip, or on compact layouts behind the organization button. */
export async function detectionTool(page: Page, scope: 'all' | 'page' = 'all'): Promise<Locator> {
  const tool = page.getByTestId(`detect-${scope}`).getByRole('button');
  // a sheet that is closing still shows its tools for a moment: look again until the tool stays
  await expect(async () => {
    if (!(await tool.isVisible())) {
      await openTools(page, 'orgFab');
    }
    await expect(tool).toBeVisible({ timeout: RETRY_TIMEOUT_MS });
  }).toPass();
  return tool;
}

/** DET-030: a long press (a held mouse button, UIX-022) opens the parameter popup. */
export async function openDetectionParams(page: Page): Promise<void> {
  await holdMouseUntil(await detectionTool(page), () => expect(page.getByTestId('detection-params')).toBeVisible());
}

/** Opens the popup, types the values as it shows them (sizes in percent) and closes it with Escape; the next rerun uses them. */
export async function editDetectionParams(page: Page, values: Partial<Record<keyof typeof TUNABLES.detection.defaultParams, number>>): Promise<void> {
  await openDetectionParams(page);
  for (const [key, value] of Object.entries(values)) {
    await page.getByTestId(`param-${key}`).fill(String(value));
    await page.getByTestId(`param-${key}`).press('Tab');
  }
  await page.getByTestId(`param-${Object.keys(values)[0]}`).press('Escape');
}

/** DET-039: a short click on the tool of all pages or of the current page. */
export async function rerunDetection(page: Page, scope: 'all' | 'page'): Promise<void> {
  await (await detectionTool(page, scope)).click();
}

/** ORG-032: while detection runs, the page counter of organization mode is "x / n+ / total", compact: "x / n+". */
export async function expectDetectionRunning(page: Page): Promise<void> {
  await expect(counter(page)).toHaveText(OPEN_COUNTER);
}

/** The counter is "x / total", without "+": no detection is running. */
export async function expectDetectionDone(page: Page, timeoutMs?: number): Promise<void> {
  await expect(counter(page)).toHaveText(CLOSED_COUNTER, timeoutMs === undefined ? {} : { timeout: timeoutMs });
}

export async function isDetectionRunning(page: Page): Promise<boolean> {
  return OPEN_COUNTER.test((await counter(page).textContent()) ?? '');
}
