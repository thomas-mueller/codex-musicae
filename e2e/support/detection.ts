import { type Locator, type Page } from '@playwright/test';

import { TUNABLES } from '../../src/config/tunables';
import { label } from './score';

const LONG_PRESS_MARGIN_MS = 200;

/** The detection tool of organization mode: in the strip, or on compact layouts behind the organization button. */
export async function detectionTool(page: Page): Promise<Locator> {
  const tool = page.getByRole('button', { name: label('detection'), exact: true });
  if (!(await tool.isVisible())) {
    await page.getByLabel(label('orgFab'), { exact: true }).click();
  }
  return tool;
}

/** DET-030: a long press (a held mouse button, UIX-022) opens the parameter popup. */
export async function openDetectionParams(page: Page): Promise<void> {
  await (await detectionTool(page)).click({ delay: TUNABLES.layout.longPressMs + LONG_PRESS_MARGIN_MS });
}

/** Opens the popup, types the values and closes it with Escape; the next rerun uses them. */
export async function editDetectionParams(page: Page, values: Partial<Record<keyof typeof TUNABLES.detection.defaultParams, number>>): Promise<void> {
  await openDetectionParams(page);
  for (const [key, value] of Object.entries(values)) {
    await page.getByTestId(`param-${key}`).fill(String(value));
    await page.getByTestId(`param-${key}`).press('Tab');
  }
  await page.getByTestId(`param-${Object.keys(values)[0]}`).press('Escape');
}

/** DET-025: a short click and the choice of all pages or the current page. */
export async function rerunDetection(page: Page, scope: 'all' | 'page'): Promise<void> {
  await (await detectionTool(page)).click();
  await page.getByTestId(`detect-${scope}`).click();
}
