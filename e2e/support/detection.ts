import { expect, type Locator, type Page } from '@playwright/test';

import { TUNABLES } from '../../src/config/tunables';
import { holdMouseUntil } from './long-press';
import { openTools } from './overlays';
import { RETRY_TIMEOUT_MS } from './timing';

const CLOSED_COUNTER = /^\d+ \/ \d+$/;
/** DET-040: the spinner of the running detection, on its tool in the strip or around the floating button. */
const spinner = (page: Page): Locator => page.locator('app-tool-area mat-progress-spinner');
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

export async function expectDetectionRunning(page: Page): Promise<void> {
  await expect(spinner(page).first()).toBeVisible();
}

/** The pages show their counter and no detection tool has a spinner. */
export async function expectDetectionDone(page: Page, timeoutMs?: number): Promise<void> {
  const options = timeoutMs === undefined ? {} : { timeout: timeoutMs };
  await expect(counter(page)).toHaveText(CLOSED_COUNTER, options);
  await expect(spinner(page)).toHaveCount(0, options);
}

export async function isDetectionRunning(page: Page): Promise<boolean> {
  return (await spinner(page).count()) > 0;
}
