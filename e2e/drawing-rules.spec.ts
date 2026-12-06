import { expect, test, type Locator, type Page } from '@playwright/test';

import { desktopTest } from './support/desktop';
import { holdMouseUntil } from './support/long-press';
import { label, openScoreInAnnotation } from './support/score';
import { openTools } from './support/overlays';

const STROKE_STEPS = 10;
const COMPACT = { width: 360, height: 800 };

const tool = (page: Page, key: 'pen' | 'highlighter') => page.getByRole('button', { name: label(key), exact: true });
const popup = (page: Page) => page.locator('app-tool-popup');
const undo = (page: Page) => page.getByRole('button', { name: label('undo'), exact: true });

/** Long press on `target`, held until `opened` shows. */
async function longPress(target: Locator, opened: Locator): Promise<void> {
  await holdMouseUntil(target, () => expect(opened).toBeVisible());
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

    await longPress(tool(page, 'pen'), popup(page));
    await popup(page).locator('.swatch button').nth(1).click();
    await popup(page).locator('.thicker').click();
    await expectDragCloses(page);
    await expectDragDraws(page);

    await longPress(tool(page, 'pen'), popup(page));
    await longPress(popup(page).locator('.swatch button').nth(2), page.locator('app-color-chooser'));
    await expect(page.locator('app-color-chooser')).toHaveCount(1);
    await expectDragCloses(page);
    await expectDragDraws(page);

    await tool(page, 'highlighter').click();
    await expectDragDraws(page);
  });
});

/** A sheet that is closing is still in the page for its animation: one opened meanwhile would stand beside it. */
const sheetGone = (page: Page) => expect(page.getByTestId('sheet')).toHaveCount(0);

test.describe('phone layout', () => {
  test.use({ viewport: COMPACT });

  desktopTest('ANN-029 ANN-030 UIX-051 a pick closes the tools sheet and the next touch draws; the touch that closes it draws nothing', async ({ page }) => {
    await openScoreInAnnotation(page);
    await openTools(page, 'toolFab');
    await page.mouse.click(COMPACT.width / 2, COMPACT.height / 4); // on the backdrop
    await sheetGone(page);
    await openTools(page, 'toolFab');
    await nothingDrawn(page);
    await tool(page, 'pen').click();
    await sheetGone(page);
    await dragOnSlide(page);
    await openTools(page, 'toolFab'); // switches the pen off, then opens the sheet
    await drawn(page);
  });
});
