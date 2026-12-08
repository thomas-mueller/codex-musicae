import { expect, test, type Page } from '@playwright/test';

import { ratioButton, withDocumentArea } from './support/document-area';
import { openScoreInOrganization, SCORE_SYSTEMS_PER_PAGE, slideCount, waitForFinalSlideCount } from './support/score';
import { RETRY_TIMEOUT_MS, SCROLL_TIMEOUT_MS } from './support/timing';

// No viewport of its own: runs with the one of each project, so also on the phone and tablet profiles.

async function choosePageBreak(page: Page, value: string): Promise<void> {
  await withDocumentArea(page, async (area) => {
    const select = area.getByTestId('page-break');
    const option = page.locator(`mat-option[data-value="${value}"]`);
    // the list can be gone again before the click, while the slides are built anew: open it again then
    await expect(async () => {
      if (!(await option.isVisible())) {
        await select.click();
      }
      await option.click({ timeout: RETRY_TIMEOUT_MS });
      await expect(select).toHaveAttribute('data-value', value, { timeout: RETRY_TIMEOUT_MS });
    }).toPass();
  });
}

/** With the playing order of a score without marks: one slide per part of each page. */
const slidesWith = (perPage: number): number => SCORE_SYSTEMS_PER_PAGE.reduce((sum, systems) => sum + Math.min(perPage, systems), 0);

test('SLD-032 SLD-025 SLD-026 SLD-027 @smoke the slides per page cut the pages and switch the ratio buttons off', async ({ page }) => {
  await openScoreInOrganization(page);
  const off = await waitForFinalSlideCount(page);
  for (const perPage of [1, 2, 3, 4]) {
    await choosePageBreak(page, String(perPage));
    await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBe(slidesWith(perPage));
  }
  await withDocumentArea(page, (area) => expect(ratioButton(area, 'showMore')).toBeDisabled());
  await choosePageBreak(page, 'auto');
  await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBeGreaterThanOrEqual(off);
  await choosePageBreak(page, 'off');
  await expect.poll(() => slideCount(page), { timeout: SCROLL_TIMEOUT_MS }).toBe(off);
});
