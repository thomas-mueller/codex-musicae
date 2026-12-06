import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { PAID_URL } from './support/editions';
import { closeFileList, currentName, expectFiles, fileRows, openFileList, switchTo } from './support/files';
import { holdMouseUntil } from './support/long-press';
import { clickMode, revealMode } from './support/modes';
import { SCORE_NAME, SCORE_PATH as SCORE, scoreBytes } from './support/score';
import { DOCUMENT_OPEN_TIMEOUT_MS } from './support/timing';

const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { a11y: Record<string, string> };
const label = (key: string) => en.a11y[key] as string;

const RETRY_TIMEOUT_MS = 1000; // one attempt of the repeated mode click
const DAMAGED = 'e2e/fixtures/damaged.pdf';
const OTHER_FAILURES = ['zero-pages.pdf', 'blank-page.pdf', 'encrypted.pdf'];
const SCORE_V2_NAME = `v2-${SCORE_NAME}`;
const named = (name: string) => ({ name, mimeType: 'application/pdf', buffer: scoreBytes });

type Upload = string | { name: string; mimeType: string; buffer: Buffer };

const FILE_CHOOSER_TIMEOUT_MS = 15_000; // fail fast with a clear error instead of hanging until the test timeout

test.beforeEach(async ({ page }) => {
  // Force the <input type="file"> path in every engine.
  await page.addInitScript(() => {
    delete (globalThis as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker;
  });
  await page.goto('/');
});

async function openFiles(page: Page, files: Upload | Upload[]): Promise<void> {
  const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
  await page.getByRole('button', { name: label('openFile'), exact: true }).click();
  await (await chooser).setFiles(files);
}

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });
const entry = (page: Page) => page.locator('[data-area="top"] app-file-item');
const popup = (page: Page) => page.getByTestId('file-list');
/** UIX-056: the recent files are a menu at the open-file button. */
const recentMenu = (page: Page) => page.getByTestId('recent-menu');

/** Holds the mouse button on the open-file button until the list shows: the desktop equivalent of a long press (UIX-022). */
async function holdOpen(page: Page): Promise<void> {
  await holdMouseUntil(button(page, 'openFile'), () => expect(page.getByTestId('recent-file').first()).toBeVisible());
}

async function previewHasInk(page: Page): Promise<boolean> {
  await expect(async () => {
    await clickMode(page, 'modeOrganization');
    await expect(page.getByTestId('org-viewer')).toBeVisible({ timeout: RETRY_TIMEOUT_MS });
  }).toPass();
  const canvas = page.locator('app-organization-viewer canvas[style*="visibility: visible"]').first();
  await expect(canvas).toBeVisible();
  return canvas.evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const data = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data;
    if (!data) {
      return false;
    }
    for (let i = 0; i < data.length; i += 4) {
      if ((data[i] ?? 255) < 128 && (data[i + 3] ?? 0) > 0) {
        return true;
      }
    }
    return false;
  });
}

test.describe('expanded', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('FIL-001 FIL-054 opening a PDF with the open button shows its entry and renders page 1', async ({ page }) => {
    await openFiles(page, SCORE);
    await expect(currentName(page)).toHaveText(SCORE_NAME);
    await expect(entry(page).getByRole('button', { name: label('closeTab'), exact: true })).toBeVisible();
    expect(await previewHasInk(page)).toBe(true);
  });

  test('FIL-001 FIL-005 FIL-023 FIL-024 FIL-028 FIL-055 three files: previous, next and the list switch between them; closing selects a neighbor', async ({ page }) => {
    const names = ['c.pdf', 'a.pdf', 'b.pdf'];
    await openFiles(page, names.map(named));
    await expect(currentName(page)).toHaveText('b.pdf');
    await expect(button(page, 'nextFile')).toHaveAttribute('aria-disabled', 'true');
    await button(page, 'previousFile').click();
    await expect(currentName(page)).toHaveText('a.pdf');
    await button(page, 'previousFile').click();
    await expect(currentName(page)).toHaveText('c.pdf');
    await expect(button(page, 'previousFile')).toHaveAttribute('aria-disabled', 'true');
    await button(page, 'nextFile').click();
    await expect(currentName(page)).toHaveText('a.pdf');
    await expectFiles(page, names);
    await switchTo(page, 'c.pdf');
    expect(await previewHasInk(page)).toBe(true);
    await expectFiles(page, names);
    await entry(page).getByRole('button', { name: label('closeTab'), exact: true }).click();
    await expect(currentName(page)).toHaveText('a.pdf');
    await openFileList(page);
    await fileRows(page).filter({ hasText: 'b.pdf' }).getByRole('button', { name: label('closeTab'), exact: true }).click();
    await expect(fileRows(page).locator('.text')).toHaveText(['a.pdf']);
    await fileRows(page).getByRole('button', { name: label('closeTab'), exact: true }).click();
    await expect(popup(page)).toHaveCount(0);
    await expect(entry(page)).toHaveCount(0);
    await expect(button(page, 'previousFile')).toHaveAttribute('aria-disabled', 'true');
  });

  test('FIL-009 TST-016 damaged, empty, blank and encrypted files open, the damaged one with an error marker, and the app stays usable', async ({ page }) => {
    await openFiles(page, DAMAGED);
    await expect(currentName(page)).toHaveText('damaged.pdf');
    await expect(entry(page).getByLabel(label('errorInvalid'), { exact: true })).toBeVisible({ timeout: DOCUMENT_OPEN_TIMEOUT_MS });
    for (const fixture of OTHER_FAILURES) {
      await openFiles(page, `e2e/fixtures/${fixture}`);
      await expect(currentName(page)).toHaveText(fixture);
    }
    await openFiles(page, SCORE);
    await expectFiles(page, ['damaged.pdf', ...OTHER_FAILURES, SCORE_NAME]);
    expect(await previewHasInk(page)).toBe(true);
  });

  // a tooltip comes with the mouse: the emulated phones and tablets run as Android and iOS, whose tooltips need a long press
  desktopTest('FIL-056 a long name is shortened and shows whole in a tooltip, a short one has none', async ({ page }) => {
    const long = `${'a very long score name '.repeat(8)}.pdf`;
    await openFiles(page, named('short.pdf'));
    await expect(currentName(page)).toHaveText('short.pdf');
    const shortened = () => currentName(page).evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(await shortened()).toBe(false);
    await currentName(page).hover();
    await page.waitForTimeout(TUNABLES.layout.tooltipHoverDelayMs * 2);
    await expect(page.locator('.cm-wrap-tooltip')).toHaveCount(0); // no tooltip while the whole name shows
    await openFiles(page, named(long));
    await expect(currentName(page)).toHaveText(long);
    expect(await shortened()).toBe(true);
    await page.mouse.move(0, 400);
    await currentName(page).hover();
    await expect(page.locator('.cm-wrap-tooltip')).toHaveText(long);
  });

  test('EDN-019 FIL-026 UIX-022 free edition: holding the open button shows the files of this run; a right click does nothing', async ({ page }, testInfo) => {
    test.skip(!['chromium', 'firefox', 'webkit'].includes(testInfo.project.name), 'mouse input: desktop projects');
    await openFiles(page, SCORE);
    await expect(currentName(page)).toHaveText(SCORE_NAME);
    await button(page, 'openFile').click({ button: 'right' });
    await expect(recentMenu(page)).toHaveCount(0);
    await holdOpen(page);
    await expect(page.getByTestId('recent-file')).toHaveText([SCORE_NAME]);
  });
});

test.describe('paid edition: recent files', () => {
  test.use({ viewport: { width: 1280, height: 800 }, baseURL: PAID_URL });

  test('FIL-008 FIL-026 UIX-022 holding the open button shows opened files, and a lost file offers the picker on a second tap', async ({ page }, testInfo) => {
    test.skip(!['chromium', 'firefox', 'webkit'].includes(testInfo.project.name), 'mouse input: desktop projects');
    await openFiles(page, [SCORE, DAMAGED]);
    await expectFiles(page, [SCORE_NAME, 'damaged.pdf']);
    await button(page, 'openFile').click({ button: 'right' });
    await expect(recentMenu(page)).toHaveCount(0);
    await holdOpen(page);
    const rows = page.getByTestId('recent-file');
    await expect(rows).toHaveText(['damaged.pdf', SCORE_NAME]);
    // The <input> path stores no handle: the first tap cannot reopen, so the entry is marked ...
    await rows.filter({ hasText: SCORE_NAME }).click();
    await expect(rows.filter({ hasText: SCORE_NAME }).locator('mat-icon')).toBeVisible();
    // ... and the second tap offers the picker.
    const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
    await rows.filter({ hasText: SCORE_NAME }).click();
    await (await chooser).setFiles(named(SCORE_V2_NAME));
    await expect(currentName(page)).toHaveText(SCORE_V2_NAME);
    await holdOpen(page);
    await expect(page.getByTestId('recent-file')).toHaveText([SCORE_V2_NAME, 'damaged.pdf']);
  });
});

test.describe('narrow', () => {
  test.use({ viewport: { width: TUNABLES.layout.minSupportedWidthPx, height: 700 } });

  test('UIX-037 FIL-054 FIL-023 FIL-024 closing and switching are in the list, the modes in the menu', async ({ page }) => {
    await openFiles(page, [named(SCORE_NAME), named('second.pdf')]);
    await expect(currentName(page)).toHaveText('second.pdf');
    await expect(button(page, 'previousFile')).toHaveCount(0); // FIL-024: narrow screens switch through the list
    await expect(button(page, 'nextFile')).toHaveCount(0);
    await expect(entry(page).locator('button.close')).toHaveCount(0); // FIL-054: closing and sending are in the list
    await expect(entry(page).locator('button.send')).toHaveCount(0);
    await switchTo(page, SCORE_NAME);
    await openFileList(page);
    await expect(fileRows(page).locator('button.close')).toHaveCount(2); // every width closes from the list
    await closeFileList(page);
    await expect(await revealMode(page, 'modeOrganization')).toBeVisible();
    await clickMode(page, 'modeOrganization');
    await expect(page.getByTestId('mode-menu')).toHaveCount(0);
    await expect(page.locator('app-shell')).toHaveAttribute('data-mode', 'organization');
  });
});
