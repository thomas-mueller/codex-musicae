import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { at, button, clickPage, closeToolMenu, openPaid, openToolMenu, ROW, savedCopy } from './support/annotations';
import { desktopTest } from './support/desktop';
import { PAID_URL } from './support/editions';
import { holdMouseUntil } from './support/long-press';
import { sidenav, toggleSettings } from './support/modes';
import { drag } from './support/saving';
import { label, openScoreInOrganization } from './support/score';

test.use({ viewport: { width: 1600, height: 800 } });

const stampToolsField = (page: Page) => page.getByTestId('stampTools');
const sameColor = (page: Page) => page.locator('[data-setting="sameAnnotationColor"]').getByRole('switch');

/** Not `uncheck()`, which looks at once: the switch shows its new state with the next change detection. */
async function switchOffSameColor(page: Page): Promise<void> {
  await sameColor(page).click();
  await expect(sameColor(page)).not.toBeChecked();
}

async function openSettings(page: Page): Promise<void> {
  if (!(await stampToolsField(page).isVisible())) {
    await toggleSettings(page); // used while the settings show, it would close the sidenav
  }
  await expect(stampToolsField(page)).toBeVisible();
}

async function setStampTools(page: Page, count: number): Promise<void> {
  await openSettings(page);
  for (let i = 1; i < count; i++) {
    await page.getByTestId('stampTools-plus').click();
  }
  await expect(stampToolsField(page)).toHaveValue(String(count));
}

test.describe('paid', () => {
  test.use({ baseURL: PAID_URL });

  desktopTest('ANN-052 the mover drags a pen stroke', async ({ page }) => {
    await openPaid(page);
    await button(page, 'pen').click();
    await drag(page, await at(page, 0.2), await at(page, 0.35));
    const [before] = (await savedCopy(page)).ink;
    await button(page, 'mover').click();
    await drag(page, await at(page, 0.27), await at(page, 0.27, ROW + 0.1));
    const { ink } = await savedCopy(page);
    expect(ink).toHaveLength(1);
    expect(ink[0]!.points[0]!.y).toBeLessThan(before!.points[0]!.y); // lower on the page
  });

  desktopTest('ANN-054 where the stamp would overlap one the cursor is the mover: a click places nothing, a drag moves', async ({ page }) => {
    await openPaid(page);
    await button(page, 'stamp').click();
    await clickPage(page, 0.4);
    const placed = await at(page, 0.4);
    await page.mouse.click(placed.x + 3, placed.y);
    await expect(page.locator('app-canvas-area .content')).toHaveCSS('cursor', 'move');
    const [first] = (await savedCopy(page)).stamps;
    expect((await savedCopy(page)).stamps).toHaveLength(1);
    await drag(page, { x: placed.x + 3, y: placed.y }, await at(page, 0.4, ROW + 0.1));
    const moved = (await savedCopy(page)).stamps;
    expect(moved).toHaveLength(1);
    expect(moved[0]!.note.at.y).toBeLessThan(first!.note.at.y);
  });

  desktopTest('ANN-055 several stamp tools are set with minus and plus, numbered, each with its own stamp, and remembered', async ({ page }) => {
    await openPaid(page);
    await setStampTools(page, 2);
    await expect(button(page, 'stamp')).toHaveCount(0);
    await expect(button(page, 'stamp1').locator('app-stamp-glyph')).toHaveAttribute('data-symbol', TUNABLES.stamps.initial[0]!);
    await expect(button(page, 'stamp2').locator('app-stamp-glyph')).toHaveAttribute('data-symbol', TUNABLES.stamps.initial[1]!);
    await button(page, 'stamp2').click();
    await openToolMenu(page, 'stamp2', 'app-stamp-popup');
    await button(page, 'moreStamps').click();
    await page.getByTestId('stamp-coda').click();
    await closeToolMenu(page);
    await clickPage(page, 0.3);
    await button(page, 'stamp1').click();
    await clickPage(page, 0.6);
    expect((await savedCopy(page)).stamps.map(({ note }) => note.symbol).sort()).toEqual(['coda', TUNABLES.stamps.initial[0]!].sort());
    await page.reload();
    await expect(button(page, 'stamp2').locator('app-stamp-glyph')).toHaveAttribute('data-symbol', 'coda');
  });

  desktopTest('ANN-056 with own colors the stamps keep theirs, picked from the menu of the stamp tool', async ({ page }) => {
    await openPaid(page);
    await openSettings(page);
    await switchOffSameColor(page);
    await button(page, 'stamp').click();
    await openToolMenu(page, 'stamp', 'app-stamp-popup');
    await holdMouseUntil(page.getByTestId('stamp-preview'), () => expect(page.locator('app-stamp-popup .swatch button').first()).toBeVisible());
    await expect(page.locator('app-stamp-popup .recent')).toHaveCount(0); // the palette is in place of the stamps
    await page.locator('app-stamp-popup .swatch button').nth(1).click();
    await expect(page.locator('app-stamp-popup .recent')).toHaveCount(TUNABLES.stamps.recentCount);
    await closeToolMenu(page);
    await clickPage(page, 0.5);
    await button(page, 'pen').click();
    await drag(page, await at(page, 0.2), await at(page, 0.3));
    const saved = await savedCopy(page);
    expect(saved.stamps[0]!.note.color).toBe(TUNABLES.colors.penPresets[1]!.toLowerCase());
    expect(saved.ink[0]!.color).toBe(TUNABLES.annotation.defaultPen.color.toLowerCase());
  });

  desktopTest('UIX-071 ANN-053 a strip higher than the window is slid by dragging without pressing a button, and all fit a phone in landscape', async ({ page }) => {
    await openPaid(page);
    await setStampTools(page, TUNABLES.stamps.tools.max);
    await page.setViewportSize({ width: 1000, height: 500 });
    await expect(sidenav(page)).toBeHidden(); // the narrower window closes it, which moves the strip
    const strip = page.locator('app-tool-area[data-tools="drawing"]');
    const from = (await button(page, 'stamp1').boundingBox())!;
    await drag(page, { x: from.x + from.width / 2, y: from.y + from.height / 2 }, { x: from.x + from.width / 2, y: 100 });
    expect(await strip.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    expect(await strip.evaluate((element) => element.offsetWidth - element.clientWidth)).toBe(0);
    await expect(strip.locator('button[aria-pressed="true"]')).toHaveCount(0);
    await page.mouse.wheel(0, -1000);
    await expect.poll(() => strip.evaluate((element) => element.scrollTop)).toBe(0);
    await page.setViewportSize({ width: 640, height: 360 });
    await button(page, 'orgFab').click();
    for (const key of ['highlighter', 'pen', 'stamp1', 'stamp5', 'text', 'mover', 'eraser', 'undo', 'redo']) {
      await expect(page.getByTestId('sheet').getByRole('button', { name: label(key), exact: true })).toBeInViewport({ ratio: 1 });
    }
  });
});

// The default build is the free one: nothing is kept between starts.
desktopTest('ANN-035 ANN-055 ANN-056 in the free edition the stamps and the new settings start at their defaults again', async ({ page }) => {
  await openScoreInOrganization(page);
  await setStampTools(page, 2);
  await openSettings(page);
  await switchOffSameColor(page);
  await page.reload();
  await openScoreInOrganization(page);
  await expect(button(page, 'stamp2')).toHaveCount(0);
  await button(page, 'stamp').click();
  await openToolMenu(page, 'stamp', 'app-stamp-popup');
  const recents = await page.locator('app-stamp-popup .recent').evaluateAll((cells) => cells.map((cell) => cell.getAttribute('data-testid')));
  expect(recents).toEqual(TUNABLES.stamps.initial.map((id) => `stamp-${id}`));
  await closeToolMenu(page);
  await openSettings(page);
  await expect(sameColor(page)).toBeChecked();
});
