import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { pressRatio, showSystemNumbers, withDocumentArea } from './support/document-area';
import { markJunction, pressTool } from './support/marks';
import { openScoreInOrganization, SCORE_SYSTEMS } from './support/score';
import { SCROLL_TIMEOUT_MS } from './support/timing';

/** PLY-010: without marks the playing order is the print order. */
const NUMBERS = Array.from({ length: SCORE_SYSTEMS }, (_, i) => String(i + 1));

const check = (page: Page, box: string) => withDocumentArea(page, (area) => area.getByTestId(box).getByRole('checkbox').click());

test('@smoke ORG-060 ORG-061 ORG-063 the boxes of the Document area and a ratio change highlight systems or slides', async ({ page }) => {
  await openScoreInOrganization(page);
  await expect(page.getByTestId('system-label')).toHaveCount(0); // ORG-060: nothing is numbered at the start
  await expect(page.getByTestId('system-fill')).toHaveCount(0);
  await pressTool(page, 'break'); // ORG-069: the system numbers show while a tool of the strip is picked
  await expect(page.getByTestId('system-label')).toHaveText(NUMBERS);
  await pressTool(page, 'break');
  await expect(page.getByTestId('system-label')).toHaveCount(0);
  await showSystemNumbers(page);
  await expect(page.getByTestId('system-label')).toHaveText(NUMBERS);

  await check(page, 'highlightSystems');
  await expect(page.getByTestId('system-fill')).toHaveCount(SCORE_SYSTEMS);
  const color = (index: number) => page.getByTestId('system-fill').nth(index).evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(await color(1)).not.toBe(await color(0));

  await check(page, 'highlightSlides');
  await expect(page.getByTestId('system-fill')).toHaveCount(0);
  await expect(page.getByTestId('slide-area').first()).toBeVisible();
  await check(page, 'highlightSlides');
  await expect(page.getByTestId('slide-area')).toHaveCount(0);

  await pressRatio(page, 'showLess'); // "Higher" is at its limit on an upright phone
  await expect(page.getByTestId('slide-number').first()).toBeVisible();
  await expect(page.getByTestId('system-label')).toHaveCount(0);
  await expect(page.getByTestId('slide-area')).toHaveCount(0, { timeout: TUNABLES.layout.ratioHighlightMs + SCROLL_TIMEOUT_MS });
  await expect(page.getByTestId('system-label')).toHaveText(NUMBERS);
});

test('ORG-065 "Show marks" hides the marks of the user until a mark tool is picked', async ({ page }) => {
  await openScoreInOrganization(page);
  await markJunction(page, 'break', 1);
  await expect(page.getByTestId('break-marker')).toHaveCount(1);
  await check(page, 'showMarks');
  await expect(page.getByTestId('break-marker')).toHaveCount(0);
  await pressTool(page, 'break');
  await expect(page.getByTestId('break-marker')).toHaveCount(1);
});
