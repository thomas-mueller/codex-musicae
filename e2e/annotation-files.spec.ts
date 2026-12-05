import { expect, test, type Page } from '@playwright/test';

import { STAMP_SHAPES } from '../src/config/stamp-shapes';
import { TEXT_METRICS } from '../src/config/text-metrics';
import { stampRect } from '../src/app/core/stamp-note';
import { textRect } from '../src/app/core/text-note';
import { at, button, clickSlide, closeToolMenu, openPaid, openToolMenu, pdfjsAnnotationPixels, ROW, savedCopy, selectTextTool, type Region } from './support/annotations';
import { desktopTest } from './support/desktop';
import { PAID_URL } from './support/editions';
import { inkedPixelsNear } from './support/pixels';
import { drag } from './support/saving';

test.use({ baseURL: PAID_URL, viewport: { width: 1600, height: 800 } });

const RED: readonly number[] = [0xd3, 0x2f, 0x2f]; // T:annotation.defaultPen.color
const COLOR_TOLERANCE = 40;
const EMPTY = { ink: 0, texts: 0, stamps: 0 };

/**
 * One of each kind on one row: highlighter, pen stroke, text, a glyph stamp and a text stamp. All at least 15 % from the sides
 * of the canvas: how wide the page is on it differs between the projects, and beside the page nothing is drawn (ANN-010).
 */
async function annotateRow(page: Page): Promise<void> {
  await button(page, 'highlighter').click();
  await drag(page, await at(page, 0.16), await at(page, 0.24));
  await button(page, 'pen').click();
  await drag(page, await at(page, 0.3), await at(page, 0.38));
  await selectTextTool(page);
  await clickSlide(page, 0.46);
  await page.keyboard.type('dolce');
  await button(page, 'stamp').click(); // confirms the text
  await clickSlide(page, 0.64);
  await openToolMenu(page, 'stamp', 'app-stamp-popup');
  await button(page, 'moreStamps').click();
  await page.getByTestId('stamp-cresc').click();
  await closeToolMenu(page);
  await clickSlide(page, 0.78);
}

const counts = (saved: Awaited<ReturnType<typeof savedCopy>>) => ({ ink: saved.ink.length, texts: saved.texts.length, stamps: saved.stamps.length });

desktopTest('SAV-018 ANN-048 pdf.js shows every kind of annotation of a saved copy where it was written', async ({ page }) => {
  await openPaid(page);
  await annotateRow(page);
  const saved = await savedCopy(page);
  expect(counts(saved)).toEqual({ ink: 2, texts: 1, stamps: 2 });
  const regions: Region[] = [
    ...saved.ink.map(({ pageIndex, points }) => {
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      return { pageIndex, rect: [Math.min(...xs), Math.min(...ys) - 1, Math.max(...xs), Math.max(...ys) + 1] };
    }),
    ...saved.texts.map(({ note }) => ({ pageIndex: note.pageIndex, rect: textRect(note, TEXT_METRICS) })),
    ...saved.stamps.map(({ note }) => ({ pageIndex: note.pageIndex, rect: stampRect(note, STAMP_SHAPES[note.symbol]!) })),
  ];
  const different = await pdfjsAnnotationPixels(page, saved.bytes, regions);
  expect(different).toHaveLength(5);
  for (const pixels of different) {
    expect(pixels).toBeGreaterThan(0);
  }
});

desktopTest('SAV-018 ORG-046 a saved copy opened again shows all of them, in annotation and in organization mode', async ({ page }) => {
  await openPaid(page);
  await annotateRow(page);
  const saved = await savedCopy(page);
  await openPaid(page, saved.bytes);
  await expect.poll(() => inkedPixelsNear(page.getByTestId('ink-canvas'), RED, COLOR_TOLERANCE)).toBeGreaterThan(0);
  await expect(page.getByTestId('ink-highlighter-canvas')).toBeVisible();
  await button(page, 'modeOrganization').click();
  await expect(page.locator('app-page-annotations canvas')).toHaveCount(2); // highlighter and the rest
  await expect.poll(() => inkedPixelsNear(page.locator('.annotations:not(.highlighter) app-page-annotations canvas').first(), RED, COLOR_TOLERANCE)).toBeGreaterThan(0);
});

desktopTest('ANN-005 ANN-045 ANN-014 one swipe of the eraser removes every kind, and one undo brings all back', async ({ page }) => {
  await openPaid(page);
  await annotateRow(page);
  await button(page, 'eraser').click();
  const from = await at(page, 0.14);
  const to = await at(page, 0.82, ROW);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 200 });
  await page.mouse.up();
  expect(counts(await savedCopy(page))).toEqual(EMPTY);
  await button(page, 'undo').click();
  expect(counts(await savedCopy(page))).toEqual({ ink: 2, texts: 1, stamps: 2 });
});

desktopTest('ANN-040 ANN-041 Escape drops a typed text; turning the slide keeps it', async ({ page }) => {
  await openPaid(page);
  await selectTextTool(page);
  await clickSlide(page, 0.3);
  await page.keyboard.type('no');
  await page.keyboard.press('Escape');
  // until it is closed on screen, the input takes the next click for itself
  await expect(page.getByTestId('text-editor')).not.toHaveClass(/open/);
  await clickSlide(page, 0.3);
  await page.keyboard.type('yes');
  await button(page, 'next').click();
  expect((await savedCopy(page)).texts.map(({ note }) => note.text)).toEqual(['yes']);
});

desktopTest('ANN-033 ANN-044 ANN-052 larger makes the next stamp larger, and a move keeps the size', async ({ page }) => {
  await openPaid(page);
  await button(page, 'stamp').click();
  await clickSlide(page, 0.25);
  await openToolMenu(page, 'stamp', 'app-stamp-popup');
  await page.locator('app-stamp-popup .larger').click();
  await closeToolMenu(page);
  await clickSlide(page, 0.55);
  const sizes = (await savedCopy(page)).stamps.map(({ note }) => note.sizePt);
  expect(sizes[1]).toBeGreaterThan(sizes[0]!);
  await button(page, 'mover').click();
  await drag(page, await at(page, 0.55), await at(page, 0.55, ROW + 0.1));
  expect((await savedCopy(page)).stamps.map(({ note }) => note.sizePt).sort()).toEqual([...sizes].sort());
});
