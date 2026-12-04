import { expect, test, type Locator, type Page } from '@playwright/test';

import { holdMouseUntil } from './support/long-press';
import { label, openScoreInAnnotation, openScoreInOrganization } from './support/score';

const ROUNDING_PX = 1;

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });

/** UIX-040: the menu touches its control on the given side, lies over it and is completely on the screen. */
async function expectAt(menu: Locator, control: Locator, side: 'above' | 'below' | 'right'): Promise<void> {
  await expect(menu).toBeVisible();
  const view = menu.page().viewportSize()!;
  await expect(async () => {
    const m = (await menu.boundingBox())!;
    const c = (await control.boundingBox())!;
    const gap = side === 'above' ? c.y - (m.y + m.height) : side === 'below' ? m.y - (c.y + c.height) : m.x - (c.x + c.width);
    expect(Math.abs(gap)).toBeLessThanOrEqual(ROUNDING_PX);
    expect(m.x).toBeGreaterThanOrEqual(-ROUNDING_PX);
    expect(m.y).toBeGreaterThanOrEqual(-ROUNDING_PX);
    expect(m.x + m.width).toBeLessThanOrEqual(view.width + ROUNDING_PX);
    expect(m.y + m.height).toBeLessThanOrEqual(view.height + ROUNDING_PX);
    if (side !== 'right') {
      expect(m.x).toBeLessThan(c.x + c.width);
      expect(m.x + m.width).toBeGreaterThan(c.x);
    }
  }).toPass();
}

async function holdOpen(page: Page): Promise<void> {
  await holdMouseUntil(button(page, 'openFile'), () => expect(page.getByTestId('recent-menu')).toBeVisible());
}

test.describe('phone', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('@smoke UIX-040 on a phone the mode choice and the More menu open at their buttons', async ({ page }) => {
    await openScoreInAnnotation(page);
    await button(page, 'modeSwitch').click();
    await expectAt(page.getByTestId('mode-menu'), button(page, 'modeSwitch'), 'below');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('mode-menu')).toHaveCount(0);
    await button(page, 'overflow').click();
    await expectAt(page.getByTestId('more-menu'), button(page, 'overflow'), 'above');
  });

  test('@smoke UIX-040 on a phone the detection choice opens at its tool, in the sheet that stays', async ({ page }) => {
    await openScoreInOrganization(page);
    await button(page, 'orgFab').click();
    await button(page, 'detection').click();
    await expectAt(page.getByTestId('detection-menu'), button(page, 'detection'), 'above');
    await expect(button(page, 'refineSystem')).toBeVisible();
  });

  test('UIX-040 on a phone the refine choice and the recent files open at their buttons', async ({ page }, testInfo) => {
    test.skip(!['chromium', 'firefox', 'webkit'].includes(testInfo.project.name), 'mouse input: desktop projects');
    await openScoreInOrganization(page);
    await button(page, 'orgFab').click();
    await holdMouseUntil(button(page, 'refineSystem'), () => expect(page.getByTestId('refine-menu')).toBeVisible());
    await expectAt(page.getByTestId('refine-menu'), button(page, 'refineSystem'), 'above');
    await page.getByTestId('refine-as-drawn').click();
    await expect(button(page, 'refineSystem')).toHaveCount(0); // choosing closes the sheet too
    await holdOpen(page);
    await expectAt(page.getByTestId('recent-menu'), button(page, 'openFile'), 'below');
  });
});

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('@smoke UIX-040 ORG-047 the zoom choice and the detection choice open at their buttons', async ({ page }) => {
    await openScoreInOrganization(page);
    await button(page, 'zoomLevel').click();
    await expectAt(page.locator('app-bottom-bar .menu'), button(page, 'zoomLevel'), 'above');
    await page.keyboard.press('Escape');
    await button(page, 'detection').click();
    await expectAt(page.getByTestId('detection-panel'), button(page, 'detection'), 'right');
  });

  test('UIX-040 the recent files open at the open-file button', async ({ page }, testInfo) => {
    test.skip(!['chromium', 'firefox', 'webkit'].includes(testInfo.project.name), 'mouse input: desktop projects');
    await openScoreInAnnotation(page);
    await holdOpen(page);
    await expectAt(page.getByTestId('recent-menu'), button(page, 'openFile'), 'below');
  });
});
