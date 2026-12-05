import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

import { TUNABLES } from '../src/config/tunables';
import { PAID_URL } from './support/editions';
import { currentName, expectFiles, fileRows, openFileList } from './support/files';
import { forceFileInput, label } from './support/score';
import { FILE_CHOOSER_TIMEOUT_MS } from './support/timing';

const FILES = ['one.pdf', 'two.pdf', 'three.pdf'];
const MANY = Array.from({ length: 30 }, (_, i) => `file-${i + 10}.pdf`);
const STEPS = 8;
/** The stored session is written after the debounce; give it a margin. */
const SESSION_WRITE_MS = TUNABLES.persistence.sessionDebounceMs * 3;

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });
const list = (page: Page) => page.getByTestId('file-list').locator('.list');
const names = (page: Page) => fileRows(page).locator('.text');

async function openFiles(page: Page, files: string[], url = '/'): Promise<void> {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const buffer = Buffer.from(await pdf.save());
  await forceFileInput(page);
  await page.goto(url);
  const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
  await button(page, 'openFile').click();
  await (await chooser).setFiles(files.map((name) => ({ name, mimeType: 'application/pdf', buffer })));
  await expect(currentName(page)).toHaveText(files.at(-1)!);
}

async function center(page: Page, row: number): Promise<{ x: number; y: number }> {
  const box = (await fileRows(page).nth(row).locator('.name').boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** The row in hand: CDK draws it as a preview, from the first movement after the long press. */
const inHand = (page: Page) => page.locator('.cdk-drag-preview');
/** A little longer than the long press, so that the next movement takes the row. */
const holdRow = (page: Page) => page.waitForTimeout(TUNABLES.layout.longPressMs * 1.5);

/** Holds the mouse button on a row past the long press. */
async function take(page: Page, row: number): Promise<void> {
  const from = await center(page, row);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await holdRow(page);
}

async function dragTo(page: Page, row: number): Promise<void> {
  const to = await center(page, row);
  await page.mouse.move(to.x, to.y, { steps: STEPS });
  await expect(inHand(page)).toBeVisible();
}

async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
}

async function swipe(cdp: CDPSession, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  for (let step = 1; step <= STEPS; step++) {
    await touch(cdp, 'touchMove', { x: from.x + ((to.x - from.x) * step) / STEPS, y: from.y + ((to.y - from.y) * step) / STEPS });
  }
}

test.describe('mouse', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test.beforeEach(({ browserName }, testInfo) => {
    test.skip(testInfo.project.name !== browserName, 'mouse input: desktop projects');
  });

  test('FIL-053 FIL-024 a held row is dragged to another place; the list stays open and previous follows the new order', async ({ page }) => {
    await openFiles(page, FILES);
    await openFileList(page);
    await take(page, 2);
    await dragTo(page, 0);
    await page.mouse.up();
    await expect(names(page)).toHaveText(['three.pdf', 'one.pdf', 'two.pdf']);
    await expect(currentName(page)).toHaveText('three.pdf');
    await page.keyboard.press('Escape');
    await expect(fileRows(page)).toHaveCount(0);
    await expect(button(page, 'previousFile')).toHaveAttribute('aria-disabled', 'true');
    await button(page, 'nextFile').click();
    await expect(currentName(page)).toHaveText('one.pdf');
  });

  test('FIL-053 Escape during a move restores the order and keeps the list; a tap then chooses a file', async ({ page }) => {
    await openFiles(page, FILES);
    await openFileList(page);
    await take(page, 0);
    await dragTo(page, 2);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(names(page)).toHaveText(FILES);
    await expect(currentName(page)).toHaveText('three.pdf');
    await fileRows(page).nth(1).locator('.name').click();
    await expect(fileRows(page)).toHaveCount(0);
    await expect(currentName(page)).toHaveText('two.pdf');
  });

  test('FIL-053 a row held at the bottom edge scrolls a long list and can be dropped at its end', async ({ page }) => {
    await openFiles(page, MANY);
    await openFileList(page);
    await list(page).evaluate((el) => (el.scrollTop = 0));
    await take(page, 0);
    const box = (await list(page).boundingBox())!;
    await page.mouse.move(box.x + 100, box.y + box.height - 2, { steps: STEPS });
    await expect.poll(() => list(page).evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1);
    await page.mouse.up();
    await expect(names(page)).toHaveText([...MANY.slice(1), MANY[0]!]);
  });

  test('FIL-053 FIL-011 the order comes back after a reload', async ({ page }) => {
    await openFiles(page, FILES, PAID_URL);
    await openFileList(page);
    await take(page, 2);
    await dragTo(page, 0);
    await page.mouse.up();
    await expect(names(page)).toHaveText(['three.pdf', 'one.pdf', 'two.pdf']);
    await page.waitForTimeout(SESSION_WRITE_MS);
    await page.reload();
    await expectFiles(page, ['three.pdf', 'one.pdf', 'two.pdf']);
  });
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'touch is sent through the DevTools protocol');
  });

  test('@smoke FIL-053 a finger that rests on a row drags it; a tap still chooses', async ({ page }) => {
    await openFiles(page, FILES);
    await openFileList(page);
    const cdp = await page.context().newCDPSession(page);
    const from = await center(page, 0);
    const to = await center(page, 2);
    await touch(cdp, 'touchStart', from);
    await holdRow(page);
    await swipe(cdp, from, to);
    await touch(cdp, 'touchEnd');
    await expect(names(page)).toHaveText(['two.pdf', 'three.pdf', 'one.pdf']);
    await expect(currentName(page)).toHaveText('three.pdf');
    await fileRows(page).first().locator('.name').tap();
    await expect(currentName(page)).toHaveText('two.pdf');
  });

  test('FIL-053 a swipe over a long list scrolls it and moves nothing', async ({ page }) => {
    await openFiles(page, MANY);
    await openFileList(page);
    await list(page).evaluate((el) => (el.scrollTop = 0));
    const cdp = await page.context().newCDPSession(page);
    const from = await center(page, 6);
    const to = await center(page, 1);
    await touch(cdp, 'touchStart', from);
    await swipe(cdp, from, to);
    await touch(cdp, 'touchEnd');
    await expect.poll(() => list(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(names(page)).toHaveText(MANY);
  });
});
