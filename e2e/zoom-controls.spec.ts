import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

import { TUNABLES } from '../src/config/tunables';
import { label, openScoreInAnnotation, openScoreInOrganization, SCORE_PAGES, scoreBytes } from './support/score';

const WIDTH_TOLERANCE_PX = 2; // rounding of the page width
const FINGER_TOLERANCE_PX = 4; // two pointers report one after the other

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

  test('ORG-058 100 % shows a page at its real size, and every percentage of the choice can be reached', async ({ page }) => {
    const first = (await PDFDocument.load(scoreBytes)).getPage(0);
    const turned = first.getRotation().angle % 180 !== 0;
    const widthPt = turned ? first.getHeight() : first.getWidth();
    await openInOrganization(page);
    await choose(page, 100);
    await expect.poll(async () => Math.abs((await pageWidths(page))[0]! - widthPt * TUNABLES.zoom.cssPxPerPt)).toBeLessThanOrEqual(WIDTH_TOLERANCE_PX);
    for (const percent of TUNABLES.zoom.percentages) {
      await choose(page, percent);
    }
  });

  test('NAV-032 zoomed in, next and previous move by one screen height; the page number follows the page shown', async ({ page }) => {
    await openInOrganization(page);
    await choose(page, Math.max(...TUNABLES.zoom.percentages));
    const viewer = page.getByTestId('org-viewer');
    const top = () => viewer.evaluate((el) => el.scrollTop);
    const view = await viewer.evaluate((el) => el.clientHeight);
    const start = await top(); // zooming keeps the middle in view, so the view is not at the top
    await page.keyboard.press('PageDown');
    await page.keyboard.press('PageDown'); // while the first step is still moving
    await expect.poll(async () => Math.abs((await top()) - (start + 2 * view))).toBeLessThanOrEqual(WIDTH_TOLERANCE_PX);
    await expect(page.locator('app-bottom-bar .indicator')).toHaveText(`1 / ${SCORE_PAGES}`);
    await button(page, 'previous').click();
    await expect.poll(async () => Math.abs((await top()) - (start + view))).toBeLessThanOrEqual(WIDTH_TOLERANCE_PX);
  });

  test('ORG-058 the percentage choice opens on its button', async ({ page }) => {
    await openInOrganization(page);
    await button(page, 'zoomLevel').click();
    const anchor = (await button(page, 'zoomLevel').boundingBox())!;
    const menu = (await page.locator('.mat-mdc-menu-panel').boundingBox())!;
    expect(Math.abs(menu.y + menu.height - anchor.y)).toBeLessThanOrEqual(WIDTH_TOLERANCE_PX);
    expect(menu.x).toBeLessThanOrEqual(anchor.x + anchor.width); // Material aligns the menu with a side of its button
    expect(menu.x + menu.width).toBeGreaterThanOrEqual(anchor.x);
  });

  test('ORG-058 fit width fills the viewer and fit page shows the whole first page again', async ({ page }) => {
    await openInOrganization(page);
    const fitPage = (await pageWidths(page))[0]!;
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
    const menu = (await page.locator('.mat-mdc-menu-panel').boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(0);
    expect(menu.x + menu.width).toBeLessThanOrEqual(360);
    expect(menu.y).toBeGreaterThanOrEqual(0);
  });
});

test.describe('annotation pinch', () => {
  test.use({ viewport: { width: 800, height: 1000 } });

  test('NAV-023 NAV-024 the content under the fingers stays there while they spread and move', async ({ page }) => {
    await openScoreInAnnotation(page);
    const slide = page.getByTestId('slide');
    const before = (await slide.boundingBox())!;
    // Above the middle of the slide: the case in which a slide lower than the stage used to slip away.
    const from = { x: before.x + before.width / 2, y: before.y + before.height / 4 };
    const move = { x: 30, y: 20 };
    await slide.evaluate(
      (target, { middle, by }) => {
        const fire = (type: string, pointerId: number, x: number, y: number): void => {
          target.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 }));
        };
        const start = 50;
        const end = 80;
        const steps = 30;
        fire('pointerdown', 11, middle.x - start, middle.y);
        fire('pointerdown', 12, middle.x + start, middle.y);
        for (let i = 1; i <= steps; i++) {
          const half = start + ((end - start) * i) / steps;
          fire('pointermove', 11, middle.x - half, middle.y);
          fire('pointermove', 12, middle.x + half, middle.y);
        }
        for (let i = 1; i <= steps; i++) {
          const x = middle.x + (by.x * i) / steps;
          const y = middle.y + (by.y * i) / steps;
          fire('pointermove', 11, x - end, y);
          fire('pointermove', 12, x + end, y);
        }
        fire('pointerup', 11, middle.x + by.x - end, middle.y + by.y);
        fire('pointerup', 12, middle.x + by.x + end, middle.y + by.y);
      },
      { middle: from, by: move },
    );
    await expect.poll(async () => (await slide.boundingBox())!.width / before.width).toBeCloseTo(1.6, 1);
    const after = (await slide.boundingBox())!;
    const scale = after.width / before.width;
    expect(Math.abs(after.x + (from.x - before.x) * scale - (from.x + move.x))).toBeLessThanOrEqual(FINGER_TOLERANCE_PX);
    expect(Math.abs(after.y + (from.y - before.y) * scale - (from.y + move.y))).toBeLessThanOrEqual(FINGER_TOLERANCE_PX);
  });
});
