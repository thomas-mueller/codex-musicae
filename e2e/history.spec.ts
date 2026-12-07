import { expect, test, type Page } from '@playwright/test';

import { pressTool, tapJump } from './support/marks';
import { drag, strokeLine, waitForDrawnPage } from './support/saving';
import { label, openScoreInOrganization } from './support/score';

// Junction 7 of the standard score is at the bottom of page 3 (see e2e/support/score.ts).
const PAGE_BOTTOM_JUNCTION = 7;

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });
// UIX-033: on the pages both tool strips have them
const undo = (page: Page) => button(page, 'undo').first();
const redo = (page: Page) => button(page, 'redo').first();

async function expectDisabled(page: Page, undoOff: boolean, redoOff: boolean): Promise<void> {
  for (const [control, off] of [[undo(page), undoOff], [redo(page), redoOff]] as const) {
    await (off ? expect(control) : expect(control).not).toHaveAttribute('aria-disabled', 'true');
  }
}

async function drawStroke(page: Page): Promise<void> {
  const line = await strokeLine(page);
  await drag(page, line.from, line.to);
}

test.use({ viewport: { width: 1280, height: 800 } });

test('ANN-062 ANN-016 NAV-037 NAV-033 draw a stroke, undo and redo it with the buttons and with Ctrl+Z', { tag: '@smoke' }, async ({ page }) => {
  await openScoreInOrganization(page);
  await waitForDrawnPage(page);
  await button(page, 'pen').click();
  await expectDisabled(page, true, true);
  await drawStroke(page);
  await expectDisabled(page, false, true);
  await undo(page).click();
  await expectDisabled(page, true, false);
  await redo(page).click();
  await expectDisabled(page, false, true);
  await page.keyboard.press('ControlOrMeta+z');
  await expectDisabled(page, true, false);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expectDisabled(page, false, true);
});

test('ANN-062 ANN-016 add a jump, undo and redo it with the buttons', async ({ page }) => {
  await openScoreInOrganization(page);
  const markers = page.getByTestId('jump-marker');
  await expectDisabled(page, true, true);
  await pressTool(page, 'jump');
  await tapJump(page, PAGE_BOTTOM_JUNCTION, 0);
  await expect(markers).toHaveCount(2);
  await undo(page).click();
  await expect(markers).toHaveCount(0);
  // the chip of the jump that is gone goes with it
  await expect(page.getByTestId('stepper-value')).toHaveCount(0);
  await expectDisabled(page, true, false);
  await redo(page).click();
  await expect(markers).toHaveCount(2);
  await expectDisabled(page, false, true);
});
