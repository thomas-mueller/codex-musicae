import { readFileSync } from 'node:fs';

import { expect, test, type Locator, type Page } from '@playwright/test';

import { PAID_URL } from './support/editions';
import { openPdfBytes } from './support/corpus';
import { holdMouseUntil } from './support/long-press';
import { markJunction } from './support/marks';
import { enterOrganization, forceFilePaths, inspect, openPdf, saveCopyDownload } from './support/saving';
import { forceFileInput, label, openScore, openScoreInOrganization, SCORE_SYSTEMS, waitForFinalSlideCount } from './support/score';
import { expectDetectionDone, expectDetectionRunning, rerunDetection } from './support/detection';
import { DETECTION_TIMEOUT_MS, detectionRunTimeoutMs } from './support/timing';
import { openTools } from './support/overlays';

/** The one system of page 1 has the junction below it as the second bar. */
const FIRST_SYSTEM = 1;
/** How far outside a system the rectangle around it is drawn, and the size of one in the blank corner (CSS px). */
const AROUND_PX = 12;
const CORNER = { inset: 3, width: 40, height: 30 };
/** Rounding of the saved coordinates and of the layout. */
const TOLERANCE_PX = 2;
/** The committed real scan of the corpus (`e2e/corpus/expected.json`): 1, 0, 6, 6 and 6 systems. Its third page has full pages of music. */
const SCAN = 'IMSLP799145-PMLP14377-tiff2pdf_-2.pdf';
const SCAN_PAGE = 2;
const SCAN_SYSTEMS = 19;
const SCAN_PAGES = 5;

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
    await openTools(page, 'orgFab');
  }
  return button;
}

async function pressTool(page: Page, key: 'refineSystem' | 'deleteSystem'): Promise<void> {
  const fab = page.getByLabel(label('orgFab'), { exact: true });
  if ((await fab.isVisible()) && (await fab.locator('mat-icon').getAttribute('data-mat-icon-name')) === key) {
    await fab.click(); // UIX-051: the floating button releases the active tool
    return;
  }
  await (await toolButton(page, key)).click();
}

/** ORG-035: a held mouse button opens the choice of the refine tool. */
async function chooseMode(page: Page, mode: 'refine-hint' | 'refine-as-drawn'): Promise<void> {
  await holdMouseUntil(await toolButton(page, 'refineSystem'), () => expect(page.getByTestId(mode)).toBeVisible());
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

/** Every system of the file while the delete tool is active. The numbers count only the systems that are played. */
const allTargets = (page: Page): Locator => page.getByTestId('delete-target');

const grown = (box: Box, by: number): Box => ({ x: box.x - by, y: box.y - by, width: box.width + 2 * by, height: box.height + 2 * by });

/** ORG-037: the saved box lies inside the drawn one, is smaller, and still covers the middle of the system it was drawn around. */
function expectSnapped(snapped: Box, drawn: Box, system: Box): void {
  expect(snapped.x).toBeGreaterThanOrEqual(drawn.x - TOLERANCE_PX);
  expect(snapped.y).toBeGreaterThanOrEqual(drawn.y - TOLERANCE_PX);
  expect(snapped.x + snapped.width).toBeLessThanOrEqual(drawn.x + drawn.width + TOLERANCE_PX);
  expect(snapped.y + snapped.height).toBeLessThanOrEqual(drawn.y + drawn.height + TOLERANCE_PX);
  expect(snapped.width * snapped.height).toBeLessThan(drawn.width * drawn.height);
  expect(snapped.y).toBeLessThan(system.y + system.height / 2);
  expect(snapped.y + snapped.height).toBeGreaterThan(system.y + system.height / 2);
}

function expectClose(actual: Box, expected: Box): void {
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(actual[key] - expected[key]), key).toBeLessThanOrEqual(TOLERANCE_PX);
  }
}

test('@smoke ORG-034 ORG-036 ORG-039 ANN-014 ANN-017 delete a system with a mark, draw it again, undo restores both', async ({ page }) => {
  await openScoreInOrganization(page);
  await markJunction(page, 'stop', FIRST_SYSTEM);
  const stops = page.getByTestId('org-bar-stop-line');
  await expect(stops.first()).toBeVisible();
  const stopCount = await stops.count();

  await pressTool(page, 'deleteSystem');
  const original = (await targetsOfFirstPage(page).first().boundingBox())!;
  await targetsOfFirstPage(page).first().click();
  await expect(allTargets(page)).toHaveCount(SCORE_SYSTEMS - 1);
  await expect(stops).toHaveCount(0);

  await page.getByRole('button', { name: label('undo'), exact: true }).click();
  await expect(allTargets(page)).toHaveCount(SCORE_SYSTEMS);
  await expect(stops).toHaveCount(stopCount);
  await targetsOfFirstPage(page).first().click();

  await pressTool(page, 'refineSystem');
  await drag(page, original);
  await expect(page.getByTestId('refine-draft').first()).toBeVisible();
  await page.getByTestId('refine-confirm').click();
  await pressTool(page, 'deleteSystem');
  await expect(allTargets(page)).toHaveCount(SCORE_SYSTEMS);
  expectClose((await targetsOfFirstPage(page).first().boundingBox())!, original);
});

test('ORG-034 the drawn rectangle is resized by a corner and by an edge', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressTool(page, 'refineSystem');
  const sheet = (await page.getByTestId('org-page-0').boundingBox())!;
  await drag(page, { x: sheet.x + CORNER.inset, y: sheet.y + CORNER.inset, width: CORNER.width, height: CORNER.height });
  const draft = page.getByTestId('refine-draft').first(); // every page has its own; this is page 1's
  const drawn = (await draft.boundingBox())!;
  const layer = page.locator('app-refine-layer').first();
  await page.mouse.move(drawn.x + drawn.width, drawn.y + drawn.height);
  await expect(layer).toHaveCSS('cursor', 'nwse-resize');
  await page.mouse.move(drawn.x + drawn.width / 2, drawn.y);
  await expect(layer).toHaveCSS('cursor', 'ns-resize');

  await drag(page, { x: drawn.x + drawn.width, y: drawn.y + drawn.height, width: AROUND_PX, height: AROUND_PX });
  const cornerResized: Box = { x: drawn.x, y: drawn.y, width: drawn.width + AROUND_PX, height: drawn.height + AROUND_PX };
  expectClose((await draft.boundingBox())!, cornerResized);

  await drag(page, { x: cornerResized.x + cornerResized.width / 2, y: cornerResized.y + cornerResized.height, width: 0, height: AROUND_PX });
  expectClose((await draft.boundingBox())!, { ...cornerResized, height: cornerResized.height + AROUND_PX });
});

test('@smoke ORG-035 ORG-037 ORG-038 hint mode snaps to the content and keeps the drawn rectangle where there is none', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressTool(page, 'deleteSystem');
  const original = (await targetsOfFirstPage(page).first().boundingBox())!;
  await targetsOfFirstPage(page).first().click();

  await chooseMode(page, 'refine-hint');
  const around = grown(original, AROUND_PX);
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
  // the targets are stacked by size, not in reading order: take the topmost system by its number
  expectClose((await targetsOfFirstPage(page).and(page.locator('[data-system="1"]')).boundingBox())!, corner);
});

test('ORG-037 hint mode snaps to the content of a real scan', async ({ page }) => {
  test.slow(); // CPU-bound detection of a scan
  await forceFileInput(page);
  await page.goto('/');
  await openPdfBytes(page, SCAN, readFileSync(`e2e/corpus/real/${SCAN}`));
  await enterOrganization(page);
  // until detection has started, the page counter looks as it does after it: without this, "done" is seen too early
  await expectDetectionRunning(page);
  await expectDetectionDone(page, detectionRunTimeoutMs(SCAN_PAGES));

  await pressTool(page, 'deleteSystem');
  await expect(allTargets(page)).toHaveCount(SCAN_SYSTEMS);
  const layer = page.locator('app-delete-layer').nth(SCAN_PAGE);
  const first = layer.locator('[data-system="1"]');
  await first.scrollIntoViewIfNeeded();
  const original = (await first.boundingBox())!;
  await first.click();

  await chooseMode(page, 'refine-hint');
  const around = grown(original, AROUND_PX);
  await drag(page, around);
  await page.getByTestId('refine-confirm').click();
  await pressTool(page, 'deleteSystem');
  await expect(allTargets(page)).toHaveCount(SCAN_SYSTEMS);
  expectSnapped((await first.boundingBox())!, around, original);
});

// Saving is a feature of the paid edition (EDN-008).
test.describe('hand edits in the saved file', () => {
  test.use({ baseURL: PAID_URL });

  test('ORG-037 hint mode snaps on a page restored from the saved file, which has no component boxes yet', async ({ page }) => {
    await forceFilePaths(page);
    await page.goto('/');
    await openScore(page);
    await waitForFinalSlideCount(page);
    await enterOrganization(page);
    await pressTool(page, 'deleteSystem');
    const original = (await targetsOfFirstPage(page).first().boundingBox())!;
    await targetsOfFirstPage(page).first().click();
    const copy = await saveCopyDownload(page);

    await page.goto('/');
    await openPdf(page, copy.bytes, copy.name);
    await enterOrganization(page);
    await expect(labels(page)).toHaveCount(SCORE_SYSTEMS - 1);

    await chooseMode(page, 'refine-hint');
    const around = grown(original, AROUND_PX);
    await drag(page, around);
    await page.getByTestId('refine-confirm').click();
    await expect(labels(page)).toHaveCount(SCORE_SYSTEMS, { timeout: DETECTION_TIMEOUT_MS });
    await pressTool(page, 'deleteSystem');
    expectSnapped((await targetsOfFirstPage(page).first().boundingBox())!, around, original);
  });

  test('@smoke ORG-041 an edit survives save and reload, and rerunning all pages asks before replacing it', async ({ page }) => {
    await forceFilePaths(page);
    await page.goto('/');
    await openScore(page);
    await waitForFinalSlideCount(page);
    await enterOrganization(page);
    await pressTool(page, 'deleteSystem');
    await targetsOfFirstPage(page).first().click();
    await expect(labels(page)).toHaveCount(SCORE_SYSTEMS - 1);

    const copy = await saveCopyDownload(page);
    const saved = await inspect(copy.bytes);
    expect(saved.json).toContain('"edited":true');

    await page.goto('/');
    await openPdf(page, copy.bytes, copy.name);
    await enterOrganization(page);
    await expect(labels(page)).toHaveCount(SCORE_SYSTEMS - 1);

    await rerunDetection(page, 'all');
    await page.getByTestId('rerun-cancel').click();
    await expect(page.getByTestId('rerun-dialog')).toHaveCount(0);
    await expect(labels(page)).toHaveCount(SCORE_SYSTEMS - 1);

    await rerunDetection(page, 'all');
    await page.getByTestId('rerun-confirm').click();
    await expect(labels(page)).toHaveCount(SCORE_SYSTEMS, { timeout: DETECTION_TIMEOUT_MS });
  });
});
