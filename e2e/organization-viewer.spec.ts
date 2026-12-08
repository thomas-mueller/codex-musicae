import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

import { enterOrganization, expectSlide, pastDeadTime, SCORE_PAGES, scoreBytes, waitForFinalSlideCount } from './support/score';
import { switchTo } from './support/files';
import { leavePresentationWithEscape } from './support/fullscreen';
import { enterFullScreen } from './support/modes';
import { DETECTION_TIMEOUT_MS } from './support/timing';

const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { a11y: Record<string, string> };
const label = (key: string) => en.a11y[key] as string;

const named = (name: string) => ({ name, mimeType: 'application/pdf', buffer: scoreBytes });
const PAGES = SCORE_PAGES;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    delete (globalThis as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker;
  });
  await page.goto('/');
});

async function openFile(page: Page, name: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: label('openFile'), exact: true }).click();
  await (await chooser).setFiles(named(name));
}

test('ORG-006 switching tabs restores the scroll position', async ({ page }) => {
  await openFile(page, 'a.pdf');
  await enterOrganization(page);
  const viewer = page.getByTestId('org-viewer');
  await expect(viewer).toBeVisible();
  await viewer.evaluate((el) => {
    el.scrollTop = 300;
  });
  await expect.poll(() => viewer.evaluate((el) => el.scrollTop)).toBe(300);
  await openFile(page, 'b.pdf');
  await expect.poll(() => page.getByTestId('org-viewer').evaluate((el) => el.scrollTop)).toBe(0);
  await switchTo(page, 'a.pdf');
  await expect.poll(() => page.getByTestId('org-viewer').evaluate((el) => el.scrollTop)).toBe(300);
});

const TILE_SIZE_PX = 1024; // T:resources.tileSizePx
const VISIBLE_PAGES_MAX = 3; // viewport page plus orgRenderPagesAround on each side

const indicator = (page: Page) => page.locator('app-bottom-bar .indicator');

/** The counter on `page`, whether or not the detection, which adds "n+" while it runs, has finished (compact layouts leave out the total then). */
const onPage = (page: number): RegExp => new RegExp(`^${page} / (\\d+\\+( / ${PAGES})?|${PAGES})$`);

async function openAndEnter(page: Page): Promise<void> {
  await openFile(page, 'a.pdf');
  await enterOrganization(page);
  await expect(indicator(page)).toHaveText(onPage(1));
}

test('ORG-001 ORG-002 ORG-064 NFR-007 the pages are stacked, only nearby ones are drawn in bounded tiles, and the counter follows scrolling', async ({ page }) => {
  await openAndEnter(page);
  const viewer = page.getByTestId('org-viewer');
  await expect(page.locator('[data-testid^="org-page-"]')).toHaveCount(PAGES);
  const heightOf = (testId: string) => page.getByTestId(testId).evaluate((el) => (el as HTMLElement).offsetHeight);
  // The pages exist before the viewport is measured; wait for the real layout.
  await expect.poll(async () => (await heightOf('org-sizer')) > (await heightOf('org-viewer'))).toBe(true);
  await expect(page.locator('app-page-tiles canvas').first()).toBeAttached();
  const info = await page.locator('app-page-tiles').evaluateAll((hosts) =>
    hosts.map((h) => ({
      canvases: Array.from(h.querySelectorAll('canvas')).map((c) => [parseFloat(c.style.width), parseFloat(c.style.height)]),
    })),
  );
  expect(info.length).toBeLessThanOrEqual(VISIBLE_PAGES_MAX);
  for (const { canvases } of info) {
    for (const [w, h] of canvases) {
      expect(w).toBeLessThanOrEqual(TILE_SIZE_PX);
      expect(h).toBeLessThanOrEqual(TILE_SIZE_PX);
    }
  }
  await viewer.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(indicator(page)).toHaveText(onPage(PAGES));
  await expect.poll(() => page.locator('app-page-tiles').count()).toBeLessThanOrEqual(VISIBLE_PAGES_MAX);
  await expect.poll(() => page.locator('app-page-tiles canvas[style*="visibility: visible"]').count()).toBeGreaterThan(0);
});

test('NFR-008 coming back from another mode and going to the previous page shows its content', async ({ page }) => {
  await openAndEnter(page);
  const next = page.getByRole('button', { name: label('next'), exact: true });
  await next.click();
  await expect(indicator(page)).toHaveText(onPage(2));
  await next.click();
  await expect(indicator(page)).toHaveText(onPage(3));
  await waitForFinalSlideCount(page);
  await enterFullScreen(page);
  await expect(page.getByTestId('org-viewer')).toHaveCount(0);
  await leavePresentationWithEscape(page); // ORG-056: the pages go to the slide, which was taken from page 3
  await expect(indicator(page)).toHaveText(onPage(3));
  await page.getByRole('button', { name: label('previous'), exact: true }).click();
  await expect(indicator(page)).toHaveText(onPage(2));
  // drawn in time is not the question (Firefox on a phone profile, with the detection still running, takes many seconds): that it is drawn
  await expect.poll(() => page.locator('app-page-tiles canvas[style*="visibility: hidden"]').count(), { timeout: DETECTION_TIMEOUT_MS }).toBe(0);
  await expect.poll(() => page.locator('app-page-tiles canvas[style*="visibility: visible"]').count()).toBeGreaterThan(0);
});

test.describe('the place between the modes', () => {
  test.use({ viewport: { width: 1280, height: 720 } }); // at fit-width a page is higher than the view

  const viewer = (page: Page) => page.getByTestId('org-viewer');

  /** Scrolls the pages by hand and lets the scroll arrive. */
  async function scrollPages(page: Page, by: number): Promise<void> {
    await viewer(page).evaluate(async (element, delta) => {
      element.scrollTop += delta;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, by);
  }

  /** Back on the pages: there, once they have gone to the slide. */
  async function backToPages(page: Page): Promise<void> {
    await leavePresentationWithEscape(page);
    await expect.poll(() => viewer(page).evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  }

  test('ORG-056 ORG-057 the slide is the same after returning to the pages and scrolling a little', async ({ page }) => {
    await openAndEnter(page);
    const count = await waitForFinalSlideCount(page);
    await enterFullScreen(page);
    for (const slide of [2, 3]) {
      await pastDeadTime(page);
      await page.keyboard.press('ArrowRight');
      await expectSlide(page, slide);
    }
    for (const delta of [30, -30]) {
      await backToPages(page);
      await scrollPages(page, delta);
      await enterFullScreen(page);
      await expectSlide(page, 3);
    }
    // the last slide: the pages end before its first system reaches the top
    await pastDeadTime(page);
    await page.keyboard.press('End');
    await expectSlide(page, count);
    await backToPages(page);
    await scrollPages(page, -30);
    await enterFullScreen(page);
    await expectSlide(page, count);
  });

  test('ORG-057 from a page without systems full screen mode takes the closest system', async ({ page }) => {
    await openAndEnter(page);
    await waitForFinalSlideCount(page);
    // the second page of the score has no system: its end is shown, so the first system of the third page is the closest
    await viewer(page).evaluate((element) => {
      const empty = element.querySelector<HTMLElement>('[data-testid="org-page-1"]')!;
      element.scrollTop += empty.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom;
    });
    await expect(indicator(page)).toHaveText(onPage(2));
    await enterFullScreen(page);
    await expectSlide(page, 2);
    // ORG-056: without a slide turn, back to the place that was left
    await backToPages(page);
    await expect(indicator(page)).toHaveText(onPage(2));
    // after one, to the slide
    await enterFullScreen(page);
    await pastDeadTime(page);
    await page.keyboard.press('ArrowRight');
    await expectSlide(page, 3);
    await backToPages(page);
    await expect(indicator(page)).toHaveText(onPage(3));
  });
});
