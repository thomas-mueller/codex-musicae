import { expect, test, type Locator, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { clickMode } from './support/modes';
import { afterRedraw, label, openScoreInAnnotation, SCORE_PAGES, waitForFinalSlideCount } from './support/score';

test.use({ viewport: { width: 1280, height: 800 } });

const SHOW_MORE_CLICKS = 8; // tall slides: some of them run over a page break
const SCROLLBAR_PX = 20; // a scrollbar that appears with the zoom takes this much of the view

const frames = (page: Page) => page.getByTestId('slide-frame');
/** The switch "Show slides" (off by default). */
const toggleSlides = (display: Locator) => display.locator('[data-setting="showSlides"] input').click();
const numbers = (page: Page) => page.locator('app-slide-frames .number');

async function changeDisplay(page: Page, change: (display: Locator) => Promise<unknown>): Promise<void> {
  await page.getByRole('button', { name: label('settings'), exact: true }).click();
  await change(page.locator('app-settings-view [data-group="display"]'));
  await page.getByRole('button', { name: label('settings'), exact: true }).click();
  await expect(page.getByTestId('org-viewer')).toBeVisible();
}

test('@smoke ORG-051 ORG-052 ORG-053 ORG-055 the slides are drawn on the pages and can be numbered or switched off', async ({ page }) => {
  await openScoreInAnnotation(page);
  for (let i = 0; i < SHOW_MORE_CLICKS; i++) {
    await page.locator('app-bottom-bar').getByRole('button', { name: label('showMore'), exact: true }).click();
  }
  await afterRedraw(page); // the count of the new ratio, not of the one before the last click
  const count = await waitForFinalSlideCount(page);
  await clickMode(page, 'modeOrganization');
  await expect(page.getByTestId('org-viewer')).toBeVisible();
  await expect(frames(page)).toHaveCount(0);
  await changeDisplay(page, toggleSlides);
  await expect(frames(page).first()).toBeVisible();
  await expect(numbers(page)).toHaveCount(0);
  const styles = await frames(page).evaluateAll((all) =>
    all.map((frame) => {
      const style = getComputedStyle(frame);
      return { line: style.borderTopStyle, color: style.borderTopColor, top: style.borderTopWidth, bottom: style.borderBottomWidth };
    }),
  );
  expect(new Set(styles.map((style) => style.line))).toEqual(new Set(TUNABLES.layout.slideFrame.lines));
  expect(new Set(styles.map((style) => style.color)).size).toBe(TUNABLES.colors.slideFrame.length);
  // the browser snaps a border to device pixels, so a thin edge is only known to be below the normal width
  const full = TUNABLES.layout.slideFrame.lineWidthPx;
  expect(styles.some((style) => Number.parseFloat(style.top) < full || Number.parseFloat(style.bottom) < full)).toBe(true);

  await changeDisplay(page, (display) => display.locator('[data-setting="pageNumbers"] select').selectOption('slide'));
  await expect(page.getByTestId('system-label')).toHaveCount(0);
  const listed = (await numbers(page).allTextContents()).flatMap((text) => text.split(TUNABLES.layout.numberSeparator).map(Number));
  expect(new Set(listed)).toEqual(new Set(Array.from({ length: count }, (_, i) => i + 1)));

  await changeDisplay(page, toggleSlides);
  await expect(frames(page)).toHaveCount(0);
  await expect(page.getByTestId('system-label').first()).toBeVisible();
});

test('ORG-056 coming from annotation mode, organization mode shows the whole current slide', async ({ page }) => {
  await openScoreInAnnotation(page);
  const count = await waitForFinalSlideCount(page);
  await page.keyboard.press('End');
  await expect(page.locator('app-bottom-bar .indicator')).toHaveText(`${count} / ${count}`);
  await clickMode(page, 'modeOrganization');
  await changeDisplay(page, toggleSlides); // the rectangle shows where the slide lies
  const viewer = page.getByTestId('org-viewer');
  await expect.poll(() => viewer.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  // the first rectangle of the last slide lies within the view
  await expect
    .poll(() =>
      viewer.evaluate(
        (el, [last, slack]) => {
          const box = el.querySelector(`[data-testid="slide-frame"][data-slides="${last}"]`)!.getBoundingClientRect();
          const view = el.getBoundingClientRect();
          return box.top >= view.top - slack! && box.bottom <= view.bottom + slack!;
        },
        [count, SCROLLBAR_PX],
      ),
    )
    .toBe(true);
});

test('@smoke ORG-057 a scrolled organization view moves the slide, an untouched one keeps it', async ({ page }) => {
  await openScoreInAnnotation(page);
  const count = await waitForFinalSlideCount(page);
  const indicator = page.locator('app-bottom-bar .indicator');
  await clickMode(page, 'modeOrganization');
  await expect(indicator).toHaveText(`1 / ${SCORE_PAGES}`); // the counter of the pages: organization mode is shown
  await page.keyboard.press('End');
  await expect(indicator).toHaveText(`${SCORE_PAGES} / ${SCORE_PAGES}`);
  await clickMode(page, 'modeAnnotation');
  await expect(indicator).not.toHaveText(`1 / ${count}`);
  const reached = (await indicator.textContent())!;
  await clickMode(page, 'modeOrganization');
  await clickMode(page, 'modeAnnotation');
  await expect(indicator).toHaveText(reached);
});
