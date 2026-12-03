import { expect, test, type Locator, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { label, openScoreInAnnotation } from './support/score';

const LONG_PRESS_MARGIN_MS = 200;
const STROKE_STEPS = 10;
const COMPACT = { width: 360, height: 800 };

const tool = (page: Page, key: 'pen' | 'highlighter') => page.getByRole('button', { name: label(key), exact: true });
const popup = (page: Page) => page.locator('app-tool-popup');
const undo = (page: Page) => page.getByRole('button', { name: label('undo'), exact: true });

async function longPress(page: Page, target: Locator): Promise<void> {
  await target.hover();
  await page.mouse.down();
  await page.waitForTimeout(TUNABLES.layout.longPressMs + LONG_PRESS_MARGIN_MS);
  await page.mouse.up();
}

/** A drag over the right half of the slide, clear of the popups beside the tools. */
async function dragOnSlide(page: Page): Promise<void> {
  const slide = (await page.getByTestId('slide-canvas').boundingBox())!;
  const y = slide.y + slide.height * 0.25;
  await page.mouse.move(slide.x + slide.width * 0.55, y);
  await page.mouse.down();
  await page.mouse.move(slide.x + slide.width * 0.85, y, { steps: STROKE_STEPS });
  await page.mouse.up();
}

const drawn = (page: Page) => expect(undo(page)).not.toHaveAttribute('aria-disabled', 'true');
const nothingDrawn = (page: Page) => expect(undo(page)).toHaveAttribute('aria-disabled', 'true');

/** The drag draws a stroke, which is then taken back, so that the next check starts without one. */
async function expectDragDraws(page: Page): Promise<void> {
  await dragOnSlide(page);
  await drawn(page);
  await undo(page).click();
  await nothingDrawn(page);
}

/** The drag only closes the open popup. */
async function expectDragCloses(page: Page): Promise<void> {
  await dragOnSlide(page);
  await expect(popup(page)).toHaveCount(0);
  await nothingDrawn(page);
}

test.describe('wide layout', () => {
  test.use({ viewport: { width: 1600, height: 700 } });

  desktopTest('ANN-029 ANN-030 the drag that closes a tool popup draws nothing; the next one draws, and so does one after a change of tool', async ({ page }) => {
    await openScoreInAnnotation(page);
    await tool(page, 'pen').click();
    await expectDragDraws(page);

    await longPress(page, tool(page, 'pen'));
    await popup(page).locator('.swatch').nth(1).click();
    await popup(page).locator('.thicker').click();
    await expectDragCloses(page);
    await expectDragDraws(page);

    await longPress(page, tool(page, 'pen'));
    await longPress(page, popup(page).locator('.swatch').nth(2));
    await expect(page.locator('app-color-chooser')).toHaveCount(1);
    await expectDragCloses(page);
    await expectDragDraws(page);

    await tool(page, 'highlighter').click();
    await expectDragDraws(page);
  });
});

test.describe('phone layout', () => {
  test.use({ viewport: COMPACT });

  desktopTest('ANN-029 ANN-030 the tools menu stays open after a pick; the touch that closes it draws nothing, the next one draws', async ({ page }) => {
    await openScoreInAnnotation(page);
    const fab = page.getByRole('button', { name: label('toolFab'), exact: true });
    await fab.click();
    await tool(page, 'pen').click();
    await expect(tool(page, 'pen')).toBeVisible();
    await dragOnSlide(page);
    await expect(tool(page, 'pen')).toBeHidden();
    await fab.click();
    await nothingDrawn(page);
    await page.keyboard.press('Escape');
    await expect(tool(page, 'pen')).toBeHidden();
    await dragOnSlide(page);
    await fab.click();
    await drawn(page);
  });
});
