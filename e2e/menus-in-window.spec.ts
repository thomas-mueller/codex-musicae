import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

import { openDetectionParams } from './support/detection';
import { entryButton, fileRows } from './support/files';
import { holdMouseUntil } from './support/long-press';
import { createJump, systemEnd } from './support/marks';
import { forceFileInput, label, openScoreInAnnotation, openScoreInOrganization } from './support/score';
import { FILE_CHOOSER_TIMEOUT_MS } from './support/timing';

const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { settings: { reset: { button: string } } };

/** UIX-041: a small phone held sideways (compact, narrow) and a low desktop window (expanded). */
const WINDOWS = [
  { name: 'phone sideways', size: { width: 568, height: 320 }, compact: true },
  { name: 'low desktop window', size: { width: 1280, height: 500 }, compact: false },
];
const MANY_FILES = 15;
const MANY_MARKS = 15;
const ROUNDING_PX = 1;

test.beforeEach(({ browserName }, testInfo) => {
  test.skip(testInfo.project.name !== browserName, 'mouse input and own window sizes: desktop projects');
});

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });
const sheet = (page: Page) => page.locator('app-popup-host .popup');

/** The box lies inside the window, and after scrolling inside it down its last control can be hit. */
async function expectInside(box: Locator): Promise<void> {
  await expect(box).toBeVisible();
  const view = box.page().viewportSize()!;
  await expect(async () => {
    const { x, y, width, height } = (await box.boundingBox())!;
    expect({ left: x >= -ROUNDING_PX, top: y >= -ROUNDING_PX, right: x + width <= view.width + ROUNDING_PX, bottom: y + height <= view.height + ROUNDING_PX }, `box ${x},${y} ${width}x${height}`)
      .toEqual({ left: true, top: true, right: true, bottom: true });
    // scrolls only what a person can scroll: `scrollIntoView` would also move clipped containers
    const hit = await box.evaluate((container) => {
      const last = Array.from(container.querySelectorAll('button, input')).at(-1) ?? container;
      for (let element = last.parentElement; element && container.contains(element); element = element.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(element).overflowY)) {
          element.scrollTop = element.scrollHeight;
        }
      }
      const at = last.getBoundingClientRect();
      const top = container.ownerDocument.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2);
      return top !== null && (last.contains(top) || top.contains(last));
    });
    expect(hit, 'the last control can be reached').toBe(true);
  }).toPass({ timeout: 5000 });
}

async function openManyFiles(page: Page): Promise<void> {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const buffer = Buffer.from(await pdf.save());
  await forceFileInput(page);
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
  await button(page, 'openFile').click();
  await (await chooser).setFiles(Array.from({ length: MANY_FILES }, (_, i) => ({ name: `file-${i + 10}.pdf`, mimeType: 'application/pdf', buffer })));
  await expect(entryButton(page)).toBeVisible();
}

for (const { name, size, compact } of WINDOWS) {
  test.describe(name, () => {
    test.use({ viewport: size });

    test(`UIX-041 ${name}: the file list and the recent files end inside the window and scroll`, async ({ page }) => {
      await openManyFiles(page);
      await entryButton(page).click();
      await expect(fileRows(page)).toHaveCount(MANY_FILES);
      await expectInside(sheet(page));
      await page.keyboard.press('Escape');
      await holdMouseUntil(button(page, 'openFile'), () => expect(page.getByTestId('recent-menu')).toBeVisible());
      await expectInside(page.getByTestId('recent-menu'));
    });

    test(`UIX-041 ${name}: the menus of annotation mode`, async ({ page }) => {
      await openScoreInAnnotation(page);
      const toolMenu = compact ? sheet(page) : page.locator('app-tool-area .side-panel');
      if (compact) {
        await button(page, 'modeSwitch').click();
        await expectInside(page.getByTestId('mode-menu'));
        await page.keyboard.press('Escape');
        await button(page, 'overflow').click();
        await expectInside(page.getByTestId('more-menu'));
        await page.keyboard.press('Escape');
        await button(page, 'toolFab').click();
        await expectInside(page.locator('app-tool-area .fab-tools'));
        await page.keyboard.press('Escape');
      }
      for (const tool of ['pen', 'highlighter', 'text', 'stamp']) {
        await test.step(tool, async () => {
          if (compact) {
            await button(page, 'toolFab').click();
          }
          await holdMouseUntil(button(page, tool), () => expect(toolMenu).toBeVisible());
          await expectInside(toolMenu);
          if (tool === 'pen') {
            const chooser = page.locator('app-color-chooser');
            await holdMouseUntil(toolMenu.locator('.swatch').first(), () => expect(chooser).toBeVisible());
            await expectInside(toolMenu);
          }
          if (tool === 'stamp') {
            await button(page, 'moreStamps').click();
            await expectInside(toolMenu);
          }
          await page.keyboard.press('Escape');
          await expect(toolMenu).toHaveCount(0);
        });
      }
    });

    test(`UIX-041 ${name}: the menus of organization mode, with many marks`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 }); // the marks are set where all tools are at hand
      await openScoreInOrganization(page);
      await createJump(page, 2, 0);
      await page.getByTestId('tool-break').click();
      for (let junction = 1; junction <= MANY_MARKS; junction++) {
        await systemEnd(page, junction, 'right').click();
      }
      await page.getByTestId('tool-break').click();
      await page.setViewportSize(size);
      await expect(page.locator('app-shell')).toHaveAttribute('data-size-class', compact ? 'compact' : 'expanded');

      const openSheet = async (): Promise<void> => {
        if (compact && !(await button(page, 'markList').isVisible())) {
          await button(page, 'orgFab').click();
          await expect(button(page, 'markList')).toBeVisible(); // else a second press of the tools button closes them
        }
      };
      await test.step('tools and zoom choice', async () => {
        if (compact) {
          await openSheet();
          await expectInside(sheet(page));
          await page.keyboard.press('Escape');
        }
        await button(page, 'zoomLevel').click();
        await expectInside(page.locator('app-bottom-bar .menu'));
        await page.keyboard.press('Escape');
      });
      await test.step('marks list', async () => {
        await openSheet();
        await button(page, 'markList').click();
        const list = compact ? sheet(page) : page.getByTestId('mark-list-panel');
        await expect(list.getByTestId('mark-list-entry').nth(MANY_MARKS - 1)).toBeAttached();
        await expectInside(list);
        await page.keyboard.press('Escape');
      });
      await test.step('detection choice and parameters', async () => {
        await openSheet();
        await button(page, 'detection').click();
        await expectInside(page.getByTestId(compact ? 'detection-menu' : 'detection-panel'));
        await page.keyboard.press('Escape');
        await expect(sheet(page)).toHaveCount(0); // it closes with the choice; the next step must not see it still there
        await openSheet();
        await openDetectionParams(page);
        await expectInside(compact ? sheet(page) : page.getByTestId('detection-panel'));
        await page.getByTestId('param-dpi').press('Escape');
      });
      await test.step('mark chip, pass stepper and text field', async () => {
        await page.keyboard.press('Escape');
        await page.getByTestId('jump-marker').first().click();
        await expectInside(page.getByTestId('selection-chip'));
        await page.getByTestId('chip-text').click();
        await expectInside(page.getByTestId('mark-text'));
        await page.getByTestId('mark-text-input').press('Escape');
        await page.getByTestId('jump-marker').first().click();
        await page.getByTestId('chip-pass').click();
        await expectInside(page.getByTestId('pass-stepper'));
        await page.keyboard.press('Escape');
      });
      // last: the refine tool stays active and its layer takes the clicks of the pages
      await test.step('refine choice', async () => {
        await openSheet();
        const menu = page.getByTestId(compact ? 'refine-menu' : 'refine-panel');
        await holdMouseUntil(button(page, 'refineSystem'), () => expect(menu).toBeVisible());
        await expectInside(menu);
        await page.keyboard.press('Escape');
      });
    });

    test(`UIX-041 ${name}: a confirmation dialog`, async ({ page }) => {
      await page.goto('/');
      await button(page, 'settings').click();
      await page.getByRole('button', { name: en.settings.reset.button, exact: true }).click();
      await expectInside(page.getByTestId('reset-dialog'));
    });
  });
}
