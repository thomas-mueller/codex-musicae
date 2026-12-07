import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

import { TUNABLES } from '../src/config/tunables';
import { label, openScoreInOrganization, SCORE_PAGES, scoreBytes } from './support/score';

const WIDTH_TOLERANCE_PX = 2; // rounding of the page width

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });
const pageWidths = (page: Page) =>
  page.locator('[data-testid^="org-page-"]').evaluateAll((pages) => pages.map((el) => (el as HTMLElement).offsetWidth));

async function openInOrganization(page: Page): Promise<void> {
  await openScoreInOrganization(page); // detection is complete: the counter of the pages alone also shows before it starts
  await expect(page.locator('app-bottom-bar .indicator')).toHaveText(`1 / ${SCORE_PAGES}`);
}

async function choose(page: Page, percent: number): Promise<void> {
  await button(page, 'zoomLevel').click();
  await page.getByTestId('zoom-menu').getByRole('menuitem', { name: `${percent}${TUNABLES.layout.percentSign}`, exact: true }).click();
  await expect(button(page, 'zoomLevel')).toHaveText(`${percent}${TUNABLES.layout.percentSign}`);
}

test.describe('organization zoom controls', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('ORG-058 100 % shows a page at its real size, fit width fills the viewer and fit page returns', async ({ page }) => {
    const first = (await PDFDocument.load(scoreBytes)).getPage(0);
    const turned = first.getRotation().angle % 180 !== 0;
    const widthPt = turned ? first.getHeight() : first.getWidth();
    await openInOrganization(page);
    const fitPage = (await pageWidths(page))[0]!;
    await choose(page, 100);
    await expect.poll(async () => Math.abs((await pageWidths(page))[0]! - widthPt * TUNABLES.zoom.cssPxPerPt)).toBeLessThanOrEqual(WIDTH_TOLERANCE_PX);
    await button(page, 'zoomLevel').click();
    await page.getByTestId('zoom-fit-width').click();
    const viewer = await page.getByTestId('org-viewer').evaluate((el) => el.clientWidth);
    await expect.poll(async () => Math.abs(Math.max(...(await pageWidths(page))) - viewer)).toBeLessThanOrEqual(WIDTH_TOLERANCE_PX);
    await button(page, 'zoomLevel').click();
    await page.getByTestId('zoom-fit-page').click();
    await expect.poll(async () => (await pageWidths(page))[0]).toBe(fitPage);
  });
});

test.describe('compact organization bar', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('ORG-058 all controls of the bottom bar fit a 360 px phone', async ({ page }) => {
    await openInOrganization(page);
    await expect(button(page, 'zoomIn')).toHaveCount(0); // narrow windows have no step buttons
    for (const key of ['previous', 'next', 'zoomLevel']) {
      const box = (await button(page, key).boundingBox())!;
      expect(box.x, key).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, key).toBeLessThanOrEqual(360);
      expect(box.width, key).toBeGreaterThanOrEqual(TUNABLES.layout.minTouchTargetPx - 1);
    }
    await button(page, 'zoomLevel').click();
    await expect(page.getByTestId('zoom-fit-page')).toBeInViewport({ ratio: 1 });
  });
});
