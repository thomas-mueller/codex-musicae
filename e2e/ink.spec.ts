import { expect, test, type Locator, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { holdMouseUntil } from './support/long-press';
import { findWhiteRun, inkedPixelsNear, pixelAt } from './support/pixels';
import { label, openScore, openScoreInOrganization } from './support/score';
import { DETECTION_TIMEOUT_MS } from './support/timing';
import { pageBox, waitForDrawnPage } from './support/saving';
import { inkLayer } from './support/annotations';
import { PAID_URL } from './support/editions';
// V2-M3 S2: these specs need saving, restoring or persisted settings, which the free build switches off.
test.use({ baseURL: PAID_URL });


test.use({ viewport: { width: 1600, height: 700 } });

const COLOR_TOLERANCE = 3;
const STROKE_STEPS = 20;
const RED: readonly number[] = [0xd3, 0x2f, 0x2f]; // T:annotation.defaultPen.color
const DARK_MAX = 70; // black ink multiplied with yellow stays black
const BLEND_TOLERANCE = 10;
const WHITE_RUN = 60;
const WHITE_MARGIN = 10;
const WHITE_INSET = 10;
const HIGHLIGHTER_YELLOW = [0xfd, 0xd8, 0x35]; // T:annotation.defaultHighlighter.color

const stage = (page: Page) => page.locator('app-canvas-area .content');
// UIX-033: both strips have undo and redo
const undoButton = (page: Page) => page.getByRole('button', { name: label('undo'), exact: true }).first();
const redoButton = (page: Page) => page.getByRole('button', { name: label('redo'), exact: true }).first();
const tool = (page: Page, key: 'pen' | 'highlighter' | 'eraser') => page.getByRole('button', { name: label(key), exact: true });
const penInk = (page: Page) => inkLayer(page);
const liveInk = (page: Page) => page.getByTestId('page-live-canvas');

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: STROKE_STEPS });
  await page.mouse.up();
}

/** A horizontal line on music, at a quarter of the height of the first page. */
async function horizontal(page: Page, from = 0.2, to = 0.6) {
  const sheet = await pageBox(page);
  const y = sheet.y + sheet.height * 0.25;
  return { from: { x: sheet.x + sheet.width * from, y }, to: { x: sheet.x + sheet.width * to, y } };
}

/** Opens the popup of a tool by a long press on its button. */
async function openToolPopup(page: Page, button: Locator): Promise<void> {
  await holdMouseUntil(button, () => expect(page.locator('app-tool-popup')).toBeVisible());
}

/** A click on the grey beside the page closes a popup (the first press only closes it, see PointerStage). */
async function closePopup(page: Page): Promise<void> {
  const area = (await stage(page).boundingBox())!;
  await page.mouse.click(area.x + 3, area.y + area.height / 2);
  await expect(page.locator('app-tool-popup')).toHaveCount(0);
}

/** Picks a color and changes the thickness by `steps` taps: positive is thicker, negative thinner. */
async function pickInPopup(page: Page, color: number, steps: number): Promise<void> {
  await page.locator('app-tool-popup .swatch button').nth(color).click();
  for (let i = 0; i < Math.abs(steps); i++) {
    await page.locator(`app-tool-popup .${steps > 0 ? 'thicker' : 'thinner'}`).click();
  }
  await closePopup(page);
}

async function startWith(page: Page, toolKey: 'pen' | 'highlighter' | 'eraser'): Promise<void> {
  await openScoreInOrganization(page);
  await tool(page, toolKey).click();
  await expect(tool(page, toolKey)).toHaveAttribute('aria-pressed', 'true');
}

desktopTest('ANN-012 ANN-014 a finished pen stroke stays on the ink layer in the pen color; undo removes it and redo brings it back', async ({ page }) => {
  await startWith(page, 'pen');
  const line = await horizontal(page);
  await drag(page, line.from, line.to);
  await expect.poll(() => inkedPixelsNear(penInk(page), RED, COLOR_TOLERANCE)).toBeGreaterThan(0);
  await expect.poll(() => inkedPixelsNear(liveInk(page), RED, COLOR_TOLERANCE)).toBe(0); // the live layer is empty again
  await expect(undoButton(page)).toBeEnabled(); // the stroke is in the history before it is undone
  await undoButton(page).click();
  // the ink layer is redrawn after the click: on a loaded CI runner that takes longer than the default wait
  await expect.poll(() => inkedPixelsNear(penInk(page), RED, COLOR_TOLERANCE), { timeout: DETECTION_TIMEOUT_MS }).toBe(0);
  await redoButton(page).click();
  await expect.poll(() => inkedPixelsNear(penInk(page), RED, COLOR_TOLERANCE), { timeout: DETECTION_TIMEOUT_MS }).toBeGreaterThan(0);
});

desktopTest('ANN-028 the highlighter multiplies with the page: black ink stays dark, white paper gets the color at the configured opacity', async ({ page }) => {
  await startWith(page, 'pen');
  // A wide black pen stroke (sixth color, widest line) ...
  await openToolPopup(page, tool(page, 'pen'));
  const { max, step } = TUNABLES.annotation.penWidth;
  await pickInPopup(page, TUNABLES.colors.penPresets.length - 1, (max - TUNABLES.annotation.defaultPen.widthPt) / step);
  const sheet = await pageBox(page);
  const line = await horizontal(page, 0.3, 0.5);
  await drag(page, line.from, line.to);
  const crossX = (line.from.x + line.to.x) / 2;
  // ... and a highlighter stroke across it.
  await tool(page, 'highlighter').click();
  await drag(page, { x: crossX, y: line.from.y - 40 }, { x: crossX, y: line.from.y + 40 });
  const [r, g, b] = await pixelAt(page, crossX, line.from.y);
  expect(Math.max(r, g, b)).toBeLessThan(DARK_MAX);
  // Over blank paper: the stroke color blended with white by the configured opacity.
  const white = await findWhiteRun(page, { x: Math.floor(sheet.x), y: Math.floor(sheet.y), width: Math.floor(sheet.width), height: Math.floor(sheet.height) }, WHITE_RUN, WHITE_MARGIN);
  expect(white, 'a blank stretch of paper on the page').not.toBeNull();
  // inside the run: its top can be the very edge of the page
  await drag(page, { x: white!.x, y: white!.y + WHITE_INSET }, { x: white!.x, y: white!.y + WHITE_RUN - WHITE_INSET });
  const [wr, wg, wb] = await pixelAt(page, white!.x, white!.y + WHITE_RUN / 2);
  const opacity = TUNABLES.annotation.highlighterOpacity;
  const full = 255;
  HIGHLIGHTER_YELLOW.forEach((channel, i) => {
    const expected = (1 - opacity) * full + opacity * channel;
    expect(Math.abs([wr, wg, wb][i]! - expected)).toBeLessThanOrEqual(BLEND_TOLERANCE);
  });
});

desktopTest('ANN-024 the color and the thickness of a tool survive a reload', async ({ page }) => {
  await startWith(page, 'pen');
  await openToolPopup(page, tool(page, 'pen'));
  const color = 3;
  await pickInPopup(page, color, -1); // one step below the default is the minimum of the pen
  await page.reload();
  await openScore(page);
  await waitForDrawnPage(page);
  await openToolPopup(page, tool(page, 'pen'));
  await expect(page.locator('app-tool-popup .swatch button').nth(color)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('app-tool-popup .thinner')).toHaveAttribute('aria-disabled', 'true');
});
