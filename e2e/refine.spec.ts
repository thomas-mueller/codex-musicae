import { expect, test, type Locator, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { label, openScoreInOrganization, SCORE_SYSTEMS } from './support/score';

const LONG_PRESS_MARGIN_MS = 200;
/** The one system of page 1 has the junction below it as the second bar. */
const BELOW_FIRST_SYSTEM_BAR = 1;
/** How far outside a system the rectangle around it is drawn, and the size of one in the blank corner (CSS px). */
const AROUND_PX = 12;
const CORNER = { inset: 3, width: 40, height: 30 };
/** Rounding of the saved coordinates and of the layout. */
const TOLERANCE_PX = 2;

test.use({ viewport: { width: 1280, height: 800 } });

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A tool button: in the strip, or on compact layouts behind the organization button. */
async function toolButton(page: Page, key: 'refineSystem' | 'deleteSystem'): Promise<Locator> {
  const button = page.getByRole('button', { name: label(key), exact: true }).first();
  if (!(await button.isVisible())) {
    await page.getByLabel(label('orgFab'), { exact: true }).click();
  }
  return button;
}

const pressTool = async (page: Page, key: 'refineSystem' | 'deleteSystem'): Promise<void> => (await toolButton(page, key)).click();

/** ORG-035: a held mouse button opens the choice of the refine tool. */
async function chooseMode(page: Page, mode: 'refine-hint' | 'refine-as-drawn'): Promise<void> {
  await (await toolButton(page, 'refineSystem')).click({ delay: TUNABLES.layout.longPressMs + LONG_PRESS_MARGIN_MS });
  await page.getByTestId(mode).click();
}

async function drag(page: Page, box: Box): Promise<void> {
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width, box.y + box.height, { steps: 5 });
  await page.mouse.up();
}

/** The targets of the delete tool on page 1, which show where its systems are. */
const targetsOfFirstPage = (page: Page): Locator => page.locator('app-delete-layer').first().getByTestId('delete-target');

const labels = (page: Page): Locator => page.getByTestId('system-label');

function expectClose(actual: Box, expected: Box): void {
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(actual[key] - expected[key]), key).toBeLessThanOrEqual(TOLERANCE_PX);
  }
}

test('@smoke ORG-034 ORG-036 ORG-039 ANN-014 ANN-017 delete a system with a mark, draw it again, undo restores both', async ({ page }) => {
  await openScoreInOrganization(page);
  await page.getByTestId('org-bar').nth(BELOW_FIRST_SYSTEM_BAR).click();
  await page.getByTestId('selection-chip').getByTestId('chip-stop').click();
  const stops = page.getByTestId('org-bar-stop-icon');
  await expect(stops.first()).toBeVisible();
  const stopCount = await stops.count();

  await pressTool(page, 'deleteSystem');
  const original = (await targetsOfFirstPage(page).first().boundingBox())!;
  await targetsOfFirstPage(page).first().click();
  await expect(labels(page)).toHaveCount(SCORE_SYSTEMS - 1);
  await expect(stops).toHaveCount(0);

  await page.getByRole('button', { name: label('undo'), exact: true }).click();
  await expect(labels(page)).toHaveCount(SCORE_SYSTEMS);
  await expect(stops).toHaveCount(stopCount);
  await targetsOfFirstPage(page).first().click();

  await pressTool(page, 'refineSystem');
  await drag(page, original);
  await expect(page.getByTestId('refine-draft')).toBeVisible();
  await page.getByTestId('refine-confirm').click();
  await expect(labels(page)).toHaveCount(SCORE_SYSTEMS);
  await pressTool(page, 'deleteSystem');
  expectClose((await targetsOfFirstPage(page).first().boundingBox())!, original);
});

test('ORG-034 the drawn rectangle is resized by a corner and by an edge', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressTool(page, 'refineSystem');
  const sheet = (await page.getByTestId('org-page-0').boundingBox())!;
  await drag(page, { x: sheet.x + CORNER.inset, y: sheet.y + CORNER.inset, width: CORNER.width, height: CORNER.height });
  const draft = page.getByTestId('refine-draft');
  const drawn = (await draft.boundingBox())!;

  await drag(page, { x: drawn.x + drawn.width, y: drawn.y + drawn.height, width: AROUND_PX, height: AROUND_PX });
  const cornerResized: Box = { x: drawn.x, y: drawn.y, width: drawn.width + AROUND_PX, height: drawn.height + AROUND_PX };
  expectClose((await draft.boundingBox())!, cornerResized);

  await drag(page, { x: cornerResized.x + cornerResized.width / 2, y: cornerResized.y + cornerResized.height, width: 0, height: AROUND_PX });
  expectClose((await draft.boundingBox())!, { ...cornerResized, height: cornerResized.height + AROUND_PX });
});

test('ORG-035 ORG-037 ORG-038 hint mode snaps to the content and keeps the drawn rectangle where there is none', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressTool(page, 'deleteSystem');
  const original = (await targetsOfFirstPage(page).first().boundingBox())!;
  await targetsOfFirstPage(page).first().click();

  await chooseMode(page, 'refine-hint');
  const around: Box = { x: original.x - AROUND_PX, y: original.y - AROUND_PX, width: original.width + 2 * AROUND_PX, height: original.height + 2 * AROUND_PX };
  await drag(page, around);
  await page.getByTestId('refine-confirm').click();
  await expect(labels(page)).toHaveCount(SCORE_SYSTEMS);
  await pressTool(page, 'deleteSystem');
  const snapped = (await targetsOfFirstPage(page).first().boundingBox())!;
  expect(snapped.width).toBeLessThan(around.width);
  expect(snapped.height).toBeLessThan(around.height);
  expect(snapped.y + snapped.height / 2).toBeGreaterThan(original.y);
  expect(snapped.y + snapped.height / 2).toBeLessThan(original.y + original.height);

  await pressTool(page, 'refineSystem');
  const sheet = (await page.getByTestId('org-page-0').boundingBox())!;
  const corner: Box = { x: sheet.x + CORNER.inset, y: sheet.y + CORNER.inset, width: CORNER.width, height: CORNER.height };
  await drag(page, corner);
  await page.getByTestId('refine-confirm').click();
  await expect(labels(page)).toHaveCount(SCORE_SYSTEMS + 1);
  await pressTool(page, 'deleteSystem');
  expectClose((await targetsOfFirstPage(page).first().boundingBox())!, corner);
});
